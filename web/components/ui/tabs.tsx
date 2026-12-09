'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import styles from './tabs.module.css';

type TabsProps = {
    label: string;
    items: { id: string; label: string; content: ReactNode }[];
};

export function Tabs({ label, items }: TabsProps) {
    const id = useId();
    const [selectedId, setSelectedId] = useState(items[0]?.id);
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    const selected = Math.max(0, items.findIndex((item) => item.id === selectedId));

    return <div>
        <div className={styles.list} role="tablist" aria-label={label}>
            {items.map((item, index) => <button key={item.id} type="button" role="tab"
                ref={(element) => { buttons.current[index] = element; }}
                className={styles.tab} id={`${id}-tab-${item.id}`}
                aria-controls={`${id}-panel-${item.id}`} aria-selected={selected === index}
                tabIndex={selected === index ? 0 : -1}
                onClick={() => setSelectedId(item.id)}
                onKeyDown={(event) => {
                    const next = event.key === 'ArrowRight' ? (index + 1) % items.length
                        : event.key === 'ArrowLeft' ? (index - 1 + items.length) % items.length
                            : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : undefined;
                    if (next !== undefined) {
                        event.preventDefault();
                        setSelectedId(items[next].id);
                        buttons.current[next]?.focus();
                    }
                }}>{item.label}</button>)}
        </div>
        {items.map((item, index) => <div key={item.id} role="tabpanel" tabIndex={0}
            className={styles.panel} id={`${id}-panel-${item.id}`}
            aria-labelledby={`${id}-tab-${item.id}`} hidden={selected !== index}>
            {item.content}
        </div>)}
    </div>;
}
