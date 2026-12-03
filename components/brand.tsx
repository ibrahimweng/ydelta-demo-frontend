import Link from 'next/link';

export function Brand({ tag }: { tag?: string }) {
  return (
    <Link href="/" className="brand" aria-label="yDelta home">
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#a797ff" />
        <path d="M16 8 25 24H7Z" fill="none" stroke="#09090c" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
      <span>yDelta</span>
      {tag && <span className="tag">{tag}</span>}
    </Link>
  );
}
