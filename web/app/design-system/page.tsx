import { Container } from '@/components/layout/container';
import { Button, ButtonLink } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog } from '@/components/ui/dialog';
import { Menu } from '@/components/ui/menu';
import { Tabs } from '@/components/ui/tabs';
import { Table } from '@/components/ui/table';
import { Pagination } from '@/components/ui/pagination';
import { Feedback } from '@/components/ui/feedback';
import { LoadingState } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Metadata } from 'next';
import styles from './page.module.css';

export const metadata: Metadata = {
    title: 'Design system — Techstore',
    robots: { index: false, follow: false },
};

export default function DesignSystemPage() {
    return (
        <main className={styles.page}>
            <Container>
                <header className={styles.header}>
                    <h1 className={styles.title}>Design system</h1>
                    <p className={styles.description}>
                        Reusable components, variants, and states.
                    </p>
                    <nav className={styles.examples} aria-label="Component sections">
                        <a href="#foundations-title">Foundations</a>
                        <a href="#buttons-title">Buttons</a>
                        <a href="#text-fields-title">Fields</a>
                        <a href="#overlays-title">Overlays</a>
                        <a href="#navigation-title">Navigation</a>
                        <a href="#feedback-title">Feedback</a>
                    </nav>
                </header>

                <section className={styles.section} aria-labelledby="foundations-title">
                    <h2 id="foundations-title" className={styles.sectionTitle}>Foundations</h2>
                    <ul className={styles.swatches}>
                        <li><span className={`${styles.swatch} ${styles.primary}`} aria-hidden="true" />Primary</li>
                        <li><span className={`${styles.swatch} ${styles.accent}`} aria-hidden="true" />Accent</li>
                        <li><span className={`${styles.swatch} ${styles.surface}`} aria-hidden="true" />Surface</li>
                        <li><span className={`${styles.swatch} ${styles.muted}`} aria-hidden="true" />Muted surface</li>
                        <li><span className={`${styles.swatch} ${styles.danger}`} aria-hidden="true" />Error</li>
                        <li><span className={`${styles.swatch} ${styles.success}`} aria-hidden="true" />Success</li>
                    </ul>
                    <p className={styles.note}>Inter typography, semantic colors, shared spacing and radii. Use existing tokens before introducing a new value. Each example below documents behavior as well as appearance.</p>
                </section>
                <section className={styles.section} aria-labelledby="buttons-title">
                    <h2 id="buttons-title" className={styles.sectionTitle}>Buttons</h2>

                    <div className={styles.examples}>
                        <Button>Primary action</Button>
                        <Button variant="secondary">
                            Secondary action
                        </Button>
                        <Button variant="accent">
                            Accent action
                        </Button>
                        <Button disabled>Disabled action</Button>
                        <Button size="large">Large action</Button>
                        <ButtonLink href="/">Back to store</ButtonLink>
                    </div>
                    <p className={styles.note}>Use buttons for actions and links for navigation. Tab reveals keyboard focus; disabled actions cannot be activated.</p>
                </section>
                <section
                    className={styles.section}
                    aria-labelledby="text-fields-title"
                >
                    <h2
                        id="text-fields-title"
                        className={styles.sectionTitle}
                    >
                        Text fields
                    </h2>

                    <TextField
                        label="Email address"
                        name="email"
                        type="email"
                        autoComplete="email"
                        description="Use the email associated with your account."
                    />

                    <TextField
                        label="Email with error"
                        name="invalidEmail"
                        type="email"
                        error="Enter a valid email address."
                    />

                    <TextField
                        label="Disabled field"
                        name="disabledExample"
                        disabled
                        defaultValue="Unavailable"
                    />
                    <TextField label="Read-only field" defaultValue="Order #123" readOnly />
                    <Select label="Product category" name="category" defaultValue="audio" description="Choose one category.">
                        <option value="audio">Audio</option>
                        <option value="phones">Phones</option>
                        <option value="wearables">Wearables</option>
                    </Select>
                    <Select label="Category with error" error="Choose an available category." defaultValue="">
                        <option value="">Select a category</option>
                        <option value="audio">Audio</option>
                    </Select>
                    <Select label="Disabled category" disabled><option>Unavailable</option></Select>
                    <Textarea label="Product description" maxLength={500} description="Up to 500 characters." />
                    <Checkbox label="Receive product updates" description="You can unsubscribe at any time." />
                    <Checkbox label="Unavailable preference" disabled />
                    <p className={styles.note}>Every field needs a visible label. Help and errors are linked to the control. Validation rules belong to the feature.</p>
                </section>
                <section className={styles.section} aria-labelledby="overlays-title">
                    <h2 id="overlays-title" className={styles.sectionTitle}>Overlays</h2>
                    <div className={styles.examples}>
                        <Dialog trigger="Open example dialog" title="Example dialog" description="Review the information before continuing.">
                            <p>This dialog keeps keyboard focus inside while open. Press Escape or use Close to return.</p>
                            <TextField label="Dialog note" />
                        </Dialog>
                        <Menu label="Catalog navigation">
                            <Link href="#buttons-title">Button examples</Link>
                            <Link href="#text-fields-title">Field examples</Link>
                        </Menu>
                    </div>
                    <p className={styles.note}>Use a dialog for a focused task. The navigation disclosure contains ordinary links: open with Enter, navigate with Tab, close with Escape.</p>
                </section>
                <section className={styles.section} aria-labelledby="navigation-title">
                    <h2 id="navigation-title" className={styles.sectionTitle}>Navigation and data</h2>
                    <Tabs label="Product information" items={[
                        { id: 'details', label: 'Details', content: <p>Thoughtfully chosen everyday technology.</p> },
                        { id: 'delivery', label: 'Delivery', content: <p>Free shipping on orders over $100.</p> },
                        { id: 'returns', label: 'Returns', content: <p>Return your order within 30 days.</p> },
                    ]} />
                    <Table caption="Example inventory">
                        <thead><tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Stock</th></tr></thead>
                        <tbody>
                            <tr><th scope="row">Studio One</th><td>$249</td><td>10</td></tr>
                            <tr><th scope="row">Buds Air</th><td>$129</td><td>25</td></tr>
                        </tbody>
                    </Table>
                    <Pagination currentPage={2} previousHref="/design-system?page=1" nextHref="/design-system?page=3" label="Example pagination" />
                    <p className={styles.note}>Use arrow keys, Home and End within tabs. Tables keep semantic headers and scroll horizontally when needed. Pagination uses links.</p>
                </section>
                <section className={styles.section} aria-labelledby="feedback-title">
                    <h2 id="feedback-title" className={styles.sectionTitle}>Feedback and loading</h2>
                    <Feedback>Changes are saved automatically.</Feedback>
                    <Feedback tone="success">Your profile has been saved.</Feedback>
                    <Feedback tone="error">We could not save your changes. Try again.</Feedback>
                    <LoadingState label="Loading example content..." />
                    <p className={styles.note}>Errors use an alert; ordinary updates use a polite status. Skeleton animation respects reduced motion. Always include a meaningful loading label.</p>
                </section>
            </Container>
        </main>
    );
}
