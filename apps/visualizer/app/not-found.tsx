import Link from "next/link";

export default function NotFound() {
  return (
    <section className="vz-intro">
      <h1 className="vz-title">No algorithm here</h1>
      <p className="vz-lede">
        That page doesn&apos;t exist yet. <Link href="/">See every algorithm</Link>.
      </p>
    </section>
  );
}
