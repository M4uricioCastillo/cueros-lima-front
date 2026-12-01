const pad = (id: number | undefined) => String(id ?? 0).padStart(4, '0');
export const orderCode = (id: number | undefined) => `PED-${pad(id)}`;
export const packageCode = (id: number | undefined) => `PAQ-${pad(id)}`;
