'use client';

import underline from "@/styles/underline.module.css";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useActionState, useId, useLayoutEffect, useRef, useState } from 'react';
import styles from './account-menu.module.css';
import { logoutAction, type LogoutState } from './logout.action';
import type { User } from './user.schema';

const initialLogoutState: LogoutState = {};

export function AccountMenu({ user }: { user: User }) {
  const popupId = useId();
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;

    function positionPopup() {
      const trigger = triggerRef.current;
      const popup = popupRef.current;
      if (!trigger || !popup) return;

      const rect = trigger.getBoundingClientRect();
      const gutter = 12;
      const gap = 8;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      const spaceBelow = Math.max(0, viewportHeight - rect.bottom - gap - gutter);
      const spaceAbove = Math.max(0, rect.top - gap - gutter);

      popup.style.maxHeight = `${Math.max(spaceBelow, spaceAbove)}px`;

      const width = popup.offsetWidth;
      const height = popup.offsetHeight;
      const left = Math.max(gutter, Math.min(rect.right - width, viewportWidth - width - gutter));
      const top = height <= spaceBelow
        ? rect.bottom + gap
        : Math.max(gutter, rect.top - height - gap);

      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    }

    positionPopup();
    window.addEventListener('resize', positionPopup);
    window.addEventListener('scroll', positionPopup, true);
    return () => {
      window.removeEventListener('resize', positionPopup);
      window.removeEventListener('scroll', positionPopup, true);
    };
  }, [open]);

  const [logoutState, logoutFormAction, pending] = useActionState(
    logoutAction,
    initialLogoutState,
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger + " " + underline.animatedUnderline}
        popoverTarget={popupId}
        aria-haspopup="dialog"
      >
        My account
      </button>

      <div
        ref={popupRef}
        id={popupId}
        popover="auto"
        role="dialog"
        aria-labelledby={titleId}
        className={styles.popup}
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
      >
        <div className={styles.heading}>
          <h2 id={titleId}>My account</h2>
          <button
            type="button"
            className={styles.close}
            popoverTarget={popupId}
            popoverTargetAction="hide"
            aria-label="Close account details"
          >
            ×
          </button>
        </div>
        <p className={styles.status}>You are signed in.</p>
        <dl className={styles.details}>
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Account type</dt>
            <dd>{user.role === 'admin' ? 'Administrator' : 'Customer'}</dd>
          </div>
        </dl>
        <nav className={styles.links} aria-label="Account navigation">
          <Link href="/account" className={styles.ordersLink} onClick={() => popupRef.current?.hidePopover()}>My profile ↗</Link>
          <Link href="/wishlists" className={styles.ordersLink} onClick={() => popupRef.current?.hidePopover()}>Wishlists ↗</Link>
          {user.role === 'admin' && <Link href="/admin/products" className={styles.ordersLink} onClick={() => popupRef.current?.hidePopover()}>Manage products ↗</Link>}
          <Link
            href="/orders"
            className={styles.ordersLink}
            onClick={() => popupRef.current?.hidePopover()}
          >
            My orders ↗
          </Link>
        </nav>
        <form action={logoutFormAction} className={styles.logout}>
          {logoutState.error && (
            <p role="alert" className={styles.error}>
              {logoutState.error}
            </p>
          )}

          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? 'Signing out...' : 'Sign out'}
          </Button>
        </form>
      </div>
    </>
  );
}
