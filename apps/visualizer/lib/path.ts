/**
 * The order the home page teaches in: each group builds on the one before. Every topic in
 * TOPICS appears exactly once (checked by a test), so a new topic cannot be left off the map.
 */
export const PATH: readonly { title: string; summary: string; topics: readonly string[] }[] = [
  {
    title: "Foundations",
    summary: "How cost grows, and the two structures everything else is built on.",
    topics: ["complexity", "arrays", "hashing"],
  },
  {
    title: "Linear structures",
    summary: "Data in a line, and patterns that walk along it.",
    topics: ["stacks-and-queues", "linked-lists", "two-pointers", "sliding-window"],
  },
  {
    title: "Sorting and searching",
    summary: "Putting things in order, then using the order.",
    topics: ["sorting", "searching"],
  },
  {
    title: "Trees and graphs",
    summary: "Structures that branch, and networks of connections.",
    topics: ["trees", "heaps", "tries", "graphs"],
  },
  {
    title: "Techniques",
    summary: "Ways of attacking a problem, whatever the data looks like.",
    topics: ["backtracking", "dynamic-programming", "greedy", "intervals"],
  },
];
