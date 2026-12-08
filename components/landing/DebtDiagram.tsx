export default function DebtDiagram({
  edges,
}: {
  edges: { from: string; to: string; amount: number }[];
}) {
  const positions: Record<string, [number, number]> = {
    A: [130, 29],
    B: [39, 108],
    C: [221, 108],
  };
  return (
    <svg
      viewBox="0 0 260 138"
      width="100%"
      height="138"
      role="img"
      aria-label={
        edges.length
          ? edges
              .map((e) => e.from + " pays " + e.to + " " + e.amount + " rupees")
              .join(", ")
          : "All three members settled"
      }
    >
      <defs>
        <marker
          id="debt-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0 0 10 5 0 10Z" fill="#be4c22" />
        </marker>
      </defs>
      {edges.map((p) => {
        const [x, y] = positions[p.from],
          [u, v] = positions[p.to],
          len = Math.hypot(u - x, v - y),
          dx = (u - x) / len,
          dy = (v - y) / len;
        return (
          <g key={p.from + p.to}>
            <path
              d={
                "M" +
                (x + dx * 17) +
                " " +
                (y + dy * 17) +
                "L" +
                (u - dx * 18) +
                " " +
                (v - dy * 18)
              }
              stroke="#be4c22"
              strokeWidth="2"
              markerEnd="url(#debt-arrow)"
            />
            <text
              x={(u + x) / 2}
              y={(v + y) / 2 - 7}
              textAnchor="middle"
              fontSize="11"
              fill="currentColor"
            >
              ₹{p.amount}
            </text>
          </g>
        );
      })}
      {Object.entries(positions).map(([n, [x, y]]) => (
        <g key={n}>
          <circle cx={x} cy={y} r="15" fill="#302d27" />
          <text x={x} y={y + 4} textAnchor="middle" fill="white" fontSize="13">
            {n}
          </text>
        </g>
      ))}
    </svg>
  );
}
