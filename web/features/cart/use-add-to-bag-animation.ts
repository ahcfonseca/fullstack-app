'use client';

import { useEffect, useRef } from 'react';
import styles from './add-to-bag-animation.module.css';

async function flyToBag(image: HTMLImageElement, signal: AbortSignal) {
    const target = document.querySelector<SVGSVGElement>('[data-shopping-bag-icon]');
    if (!target || !image.complete || !image.naturalWidth || signal.aborted) return;

    const source = image.getBoundingClientRect();
    const destination = target.getBoundingClientRect();
    if (!source.width || !destination.width) return;

    const size = 56;
    const left = source.left + (source.width - size) / 2;
    const top = source.top + (source.height - size) / 2;
    const x = destination.left + destination.width / 2 - left - size / 2;
    const y = destination.top + destination.height / 2 - top - size / 2;
    const thumbnail = new Image(size, size);
    thumbnail.src = image.currentSrc || image.src;
    thumbnail.alt = '';
    thumbnail.setAttribute('aria-hidden', 'true');
    thumbnail.className = styles.thumbnail;
    thumbnail.style.left = `${left}px`;
    thumbnail.style.top = `${top}px`;
    document.body.append(thumbnail);

    let animation: Animation | undefined;
    const cancel = () => animation?.cancel();
    signal.addEventListener('abort', cancel, { once: true });

    try {
        animation = thumbnail.animate([
            { transform: 'translate(0, 0) scale(1)', opacity: 1 },
            { transform: `translate(${x * 0.35}px, ${y * 0.35 - 45}px) scale(0.85)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${x * 0.85}px, ${y * 0.85 - 12}px) scale(0.55)`, opacity: 0.95, offset: 0.85 },
            { transform: `translate(${x}px, ${y}px) scale(0.12)`, opacity: 0 },
        ], { duration: 650, easing: 'cubic-bezier(0.35, 0, 0.7, 0.55)', fill: 'forwards' });
        await animation.finished;
        thumbnail.remove();

        if (signal.aborted || !target.isConnected || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        animation = target.animate([
            { transform: 'translateX(0) rotate(0deg)' },
            { transform: 'translateX(-3px) rotate(-12deg)' },
            { transform: 'translateX(3px) rotate(10deg)' },
            { transform: 'translateX(-2px) rotate(-7deg)' },
            { transform: 'translateX(1px) rotate(4deg)' },
            { transform: 'translateX(0) rotate(0deg)' },
        ], { duration: 320, easing: 'ease-out' });
        await animation.finished;
    } catch {
        // Decorative animation cancellation must not interrupt cart updates.
    } finally {
        signal.removeEventListener('abort', cancel);
        animation?.cancel();
        thumbnail.remove();
    }
}

export function useAddToBagAnimation() {
    const imageRef = useRef<HTMLImageElement>(null);
    const activeAnimations = useRef(new Set<AbortController>());

    useEffect(() => {
        const animations = activeAnimations.current;
        return () => {
            animations.forEach((controller) => controller.abort());
            animations.clear();
        };
    }, []);

    function animateAddToBag() {
        const image = imageRef.current;
        if (!image || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const controller = new AbortController();
        activeAnimations.current.add(controller);
        void flyToBag(image, controller.signal).finally(() => {
            activeAnimations.current.delete(controller);
        });
    }

    return { imageRef, animateAddToBag };
}
