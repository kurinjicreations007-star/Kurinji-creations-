import Link from "next/link";
export default function NotFound() { return <div className="wrap page"><h1>This page is not here</h1><p className="lead">The piece may have been sold or the link may be mistyped.</p><Link className="btn" href="/shop">Shop all pieces</Link></div>; }
