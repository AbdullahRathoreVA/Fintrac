import type { CustomerSummary, ScoreRequest } from "./types";

export type ScenarioKey = "normal" | "takeover" | "card_testing" | "mule" | "social";

export interface ScenarioStep {
  label: string;
  req: Omit<ScoreRequest, "customer_id" | "persist">;
}

export interface ScenarioDef {
  key: ScenarioKey;
  title: string;
  summary: string;
  build: (c: CustomerSummary, cities: string[]) => ScenarioStep[];
}

function otherCity(c: CustomerSummary, cities: string[]) {
  const pool = cities.filter((x) => x !== c.home_city);
  return pool.length ? pool[(c.id.charCodeAt(c.id.length - 1) + 3) % pool.length] : c.home_city;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    key: "normal",
    title: "Normal grocery purchase",
    summary: "An everyday card-present purchase from the customer's usual phone in their home city.",
    build: (c) => [
      {
        label: "Grocery at a usual store",
        req: { amount: 2450, category: "grocery", channel: "pos", device_id: c.main_device, city: c.home_city, minutes_after_last: 240 },
      },
    ],
  },
  {
    key: "takeover",
    title: "Account takeover",
    summary: "Someone signs in on a device the customer has never used, from another city, and buys expensive electronics.",
    build: (c, cities) => [
      {
        label: "Electronics from a new device in another city",
        req: { amount: 185000, category: "electronics", channel: "ecommerce", device_id: "D-X007", city: otherCity(c, cities), minutes_after_last: 300 },
      },
    ],
  },
  {
    key: "card_testing",
    title: "Card-testing burst",
    summary: "Five tiny online purchases two minutes apart to check the card works, then one large electronics order.",
    build: (c) => {
      const small = [120, 85, 240, 160, 95];
      return [
        ...small.map((amount, i) => ({
          label: `Small marketplace purchase ${i + 1} of 5`,
          req: {
            amount,
            category: "online_marketplace",
            channel: "ecommerce",
            device_id: "D-X019",
            city: c.home_city,
            minutes_after_last: i === 0 ? 90 : 2,
          },
        })),
        {
          label: "Large electronics order",
          req: { amount: 145000, category: "electronics", channel: "ecommerce", device_id: "D-X019", city: c.home_city, minutes_after_last: 3 },
        },
      ];
    },
  },
  {
    key: "mule",
    title: "Mule transfers",
    summary: "Three wallet transfers just under PKR 50,000 to the same payee, four minutes apart, from a new device.",
    build: (c) =>
      [49000, 48600, 49350].map((amount, i) => ({
        label: `Transfer ${i + 1} of 3 to payee P-M003`,
        req: {
          amount,
          category: "p2p_transfer",
          channel: "wallet_transfer",
          device_id: "D-X012",
          city: c.home_city,
          payee_id: "P-M003",
          minutes_after_last: i === 0 ? 60 : 4,
        },
      })),
  },
  {
    key: "social",
    title: "Social engineering",
    summary: "The customer is talked into sending one large transfer to a payee they have never paid, from their own phone.",
    build: (c) => [
      {
        label: "Large transfer to a first-time payee",
        req: {
          amount: 120000,
          category: "p2p_transfer",
          channel: "wallet_transfer",
          device_id: c.main_device,
          city: c.home_city,
          payee_id: `P-S${String(1000 + Math.floor(Math.random() * 9000))}`,
          minutes_after_last: 45,
        },
      },
    ],
  },
];
