import Link from 'next/link';
import styles from './pagination.module.css';

type PaginationProps = {
    currentPage: number;
    previousHref?: string;
    nextHref?: string;
    label?: string;
};

export function Pagination({ currentPage, previousHref, nextHref, label = 'Pagination' }: PaginationProps) {
    return <nav className={styles.pagination} aria-label={label}>
        {previousHref && <Link href={previousHref}>Previous page</Link>}
        <span aria-current="page">Page {currentPage}</span>
        {nextHref && <Link href={nextHref}>Next page</Link>}
    </nav>;
}
