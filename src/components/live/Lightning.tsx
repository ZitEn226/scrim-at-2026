export type Point = readonly [number, number];

// Fixed seeds keep the fine, irregular fractures identical during SSR and hydration.
export function fracture(points: readonly Point[], seed: number, roughness = 13) {
  let state = seed;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const result: Point[] = [];
  points.forEach((point, index) => {
    const next = points[index + 1];
    result.push(point);
    if (!next) return;
    const dx = next[0] - point[0];
    const dy = next[1] - point[1];
    const length = Math.hypot(dx, dy) || 1;
    const steps = Math.max(3, Math.ceil(length / 12));
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      const offset = (random() - 0.5) * roughness;
      result.push([point[0] + dx * t - dy / length * offset, point[1] + dy * t + dx / length * offset]);
    }
  });
  return result.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

const strikes: { trunk: Point[]; branches: Point[][] }[] = [
  {
    trunk: [[245, -15], [213, 32], [231, 53], [171, 89], [189, 104], [124, 153], [151, 165], [83, 230], [105, 249], [39, 326], [53, 352], [12, 419]],
    branches: [[[171, 89], [112, 99], [127, 116], [54, 147], [-10, 169]], [[124, 153], [185, 195], [164, 207], [215, 259], [237, 315]], [[83, 230], [47, 235], [62, 260], [-12, 310]]],
  },
  {
    trunk: [[1654, -15], [1705, 39], [1682, 59], [1754, 99], [1729, 122], [1812, 179], [1781, 192], [1846, 260], [1827, 284], [1893, 353], [1878, 384], [1935, 446]],
    branches: [[[1754, 99], [1822, 80], [1814, 103], [1881, 131], [1930, 164]], [[1812, 179], [1743, 213], [1763, 230], [1709, 286], [1692, 329]], [[1846, 260], [1900, 245], [1888, 266], [1940, 302]]],
  },
  {
    trunk: [[-15, 498], [30, 535], [10, 561], [49, 614], [26, 638], [85, 710], [62, 727], [112, 807], [93, 837], [149, 909], [132, 939], [197, 1029], [176, 1095]],
    branches: [[[49, 614], [110, 626], [96, 649], [158, 695], [184, 742]], [[85, 710], [20, 759], [38, 778], [-10, 839]], [[149, 909], [211, 917], [194, 944], [273, 988], [310, 1045]]],
  },
  {
    trunk: [[1935, 481], [1890, 529], [1910, 552], [1865, 608], [1885, 631], [1825, 703], [1847, 728], [1798, 796], [1817, 824], [1764, 908], [1786, 930], [1731, 1004], [1752, 1095]],
    branches: [[[1865, 608], [1801, 637], [1819, 660], [1760, 701], [1734, 755]], [[1825, 703], [1893, 744], [1876, 772], [1940, 818]], [[1764, 908], [1699, 925], [1716, 947], [1639, 990], [1604, 1048]]],
  },
  {
    trunk: [[351, 1095], [421, 1042], [447, 1054], [528, 1007], [552, 1026], [654, 966], [679, 985], [774, 933], [817, 941], [926, 895]],
    branches: [[[528, 1007], [524, 959], [547, 966], [586, 901]], [[774, 933], [795, 991], [824, 981], [876, 1041], [904, 1090]]],
  },
  {
    trunk: [[1587, 1095], [1512, 1043], [1489, 1056], [1409, 1004], [1382, 1024], [1299, 966], [1278, 983], [1185, 936], [1148, 948], [1010, 896]],
    branches: [[[1409, 1004], [1418, 959], [1390, 965], [1360, 902]], [[1185, 936], [1169, 994], [1142, 981], [1087, 1044], [1065, 1090]]],
  },
];

strikes.push(
  {
    trunk: [[60, 1095], [120, 1050], [104, 1030], [190, 1001], [176, 982], [262, 968], [300, 940]],
    branches: [[[190, 1001], [214, 1040], [262, 1062]], [[104, 1030], [60, 1004], [10, 1010]]],
  },
  {
    trunk: [[1860, 1095], [1800, 1046], [1816, 1026], [1730, 998], [1745, 979], [1660, 962], [1620, 935]],
    branches: [[[1730, 998], [1706, 1038], [1656, 1060]], [[1816, 1026], [1860, 1000], [1912, 1006]]],
  },
);

const bolts = strikes.map(({ trunk, branches }, index) => ({
  trunk: fracture(trunk, index + 17),
  branches: branches.map((branch, branchIndex) => fracture(branch, index * 31 + branchIndex + 5, 9)).join(" "),
}));

export function ScoreboardLightning() {
  return (
    <div className="sb-storm" aria-hidden="true">
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="none" className="sb-storm-svg">
        {bolts.map(({ trunk, branches }, index) => (
          <g key={index} className={`sb-bolt sb-bolt-${index}`}>
            <path d={trunk} className="sb-bolt-halo" />
            <path d={branches} className="sb-bolt-branch-glow" />
            <path d={branches} className="sb-bolt-branch" />
            <path d={trunk} className="sb-bolt-line" />
            <path d={trunk} className="sb-bolt-core" />
          </g>
        ))}
      </svg>
    </div>
  );
}