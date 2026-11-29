import Link from "next/link";

export default function NotFound() {
  return (
    <div className="sg-narrow" style={{ paddingBlock: "5rem", textAlign: "center" }}>
      <h1>404</h1>
      <p className="sg-muted">Seda lehte ei leitud · This page was not found · Страница не найдена</p>
      <Link className="sg-btn sg-btn--primary" href="/">
        SASSYGAME
      </Link>
    </div>
  );
}
