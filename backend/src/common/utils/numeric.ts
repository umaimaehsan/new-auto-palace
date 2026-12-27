// Postgres returns DECIMAL columns as strings. This turns them into normal numbers.
export const numeric = {
  to: (value: number | null) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
