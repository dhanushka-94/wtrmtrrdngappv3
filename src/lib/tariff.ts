export type TariffSlab = {
  name?: string;
  tier_from: number;
  tier_to: number | null;
  rate_per_unit: number;
  fixed_charge: number;
};

export type TariffGroup = {
  customer_type: string;
  slabs: TariffSlab[];
};

export type TariffTable = {
  currency: string;
  unit: string;
  as_of: string;
  tariffs: TariffGroup[];
};

export type PriceLine = {
  name: string;
  /** Units this line actually covers, such as "0-5 units". */
  range?: string;
  units: number;
  ratePerUnit: number;
  charge: number;
  fixedCharge: number;
};

export type PriceResult = {
  customerType: string;
  consumption: number;
  waterCharges: number;
  fixedCharge: number;
  otherCharges: number;
  total: number;
  currency: string;
  lines: PriceLine[];
};

export function consumptionBetween(currentReading: number, previousReading: number) {
  return Math.max(0, roundMoney(currentReading - previousReading));
}

export function priceConsumption(table: TariffTable, customerType: string, consumption: number): PriceResult | null {
  const group = findTariffGroup(table, customerType);
  if (!group) return null;

  const units = Math.max(0, consumption);
  const fixed = group.slabs.find((slab) => slab.tier_from === 0 && slab.tier_to === 0);
  const fixedCharge = roundMoney(Number(fixed?.fixed_charge ?? 0));
  const otherCharges = 0;

  if (units === 0) {
    return {
      customerType,
      consumption: 0,
      waterCharges: 0,
      fixedCharge,
      otherCharges,
      total: roundMoney(fixedCharge + otherCharges),
      currency: table.currency || 'LKR',
      lines: [],
    };
  }

  const slabs = group.slabs
    .filter((slab) => !(slab.tier_from === 0 && slab.tier_to === 0))
    .slice()
    .sort((left, right) => left.tier_from - right.tier_from);

  const lines: PriceLine[] = [];
  let cursor = 1;
  for (const slab of slabs) {
    if (cursor > units) break;
    const slabEnd = slab.tier_to == null ? units : slab.tier_to;
    const start = Math.max(cursor, slab.tier_from);
    const end = Math.min(slabEnd, units);
    if (start > end) continue;
    const slabUnits = end - start + 1;
    const charge = roundMoney(slabUnits * Number(slab.rate_per_unit));
    lines.push({
      name: slab.name || `${slab.tier_from}+`,
      range: unitRange(slab.tier_from, slab.tier_to, end),
      units: slabUnits,
      ratePerUnit: Number(slab.rate_per_unit),
      charge,
      fixedCharge: 0,
    });
    cursor = end + 1;
  }

  const waterCharges = roundMoney(lines.reduce((sum, line) => sum + line.charge, 0));
  return {
    customerType,
    consumption: units,
    waterCharges,
    fixedCharge,
    otherCharges,
    total: roundMoney(waterCharges + fixedCharge + otherCharges),
    currency: table.currency || 'LKR',
    lines,
  };
}

function findTariffGroup(table: TariffTable, customerType: string) {
  const groups = table.tariffs ?? [];
  const exact = groups.find((item) => item.customer_type === customerType);
  if (exact) return exact;

  const wanted = normalizeType(customerType);
  const sameName = groups.find((item) => normalizeType(item.customer_type) === wanted);
  if (sameName) return sameName;

  if (wanted === 'residential' || wanted === 'domestic' || wanted === 'nonstaff') {
    return groups.find((item) => normalizeType(item.customer_type) === 'nonstaff') ?? null;
  }
  return null;
}

function unitRange(tierFrom: number, tierTo: number | null, consumedEnd: number) {
  const from = Number(tierFrom);
  const to = tierTo == null ? consumedEnd : Math.min(Number(tierTo), consumedEnd);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return '';
  return from === to ? `${from} unit` : `${from}-${to} units`;
}

function normalizeType(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
