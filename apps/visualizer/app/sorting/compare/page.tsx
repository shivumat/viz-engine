import type { Metadata } from "next";
import Link from "next/link";
import { CompareBench } from "../../../components/CompareBench";
import { vtName } from "../../../lib/vt";

export const metadata: Metadata = {
  title: "Compare two sorts",
  description: "Race two sorting algorithms on the same input, step for step.",
};

export default function ComparePage() {
  return (
    <>
      <nav className="vz-crumbs" aria-label="Breadcrumb">
        <Link href="/">All algorithms</Link>
        <span aria-hidden="true">/</span>
        <span>Sorting</span>
      </nav>
      <header className="vz-algo-header">
        <h1
          className="vz-title vz-algo-title"
          style={{ viewTransitionName: vtName("/sorting/compare") }}
        >
          Compare two sorts
        </h1>
        <p className="vz-algo-summary">
          The same values, two algorithms, one clock: both advance one step per tick. The counters
          under each side show the comparisons and moves it has spent so far.
        </p>
      </header>
      <CompareBench />
    </>
  );
}
