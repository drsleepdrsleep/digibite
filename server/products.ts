/**
 * Digibite Repair Services - Product Catalog
 * Centralized product definitions for Stripe integration
 */

export interface RepairService {
  id: string;
  name: string;
  description: string;
  price: number; // in cents (e.g., 2999 = $29.99)
  currency: string;
  category: string;
  estimatedTime: string;
}

export const REPAIR_SERVICES: RepairService[] = [
  {
    id: "lcd_replacement",
    name: "LCD Screen Replacement",
    description: "Professional LCD/OLED screen replacement for smartphones and tablets",
    price: 4999, // $49.99
    currency: "usd",
    category: "Screen Repair",
    estimatedTime: "1-2 hours",
  },
  {
    id: "battery_replacement",
    name: "Battery Replacement",
    description: "Battery replacement with genuine or high-quality compatible batteries",
    price: 2999, // $29.99
    currency: "usd",
    category: "Battery Service",
    estimatedTime: "30-45 minutes",
  },
  {
    id: "charging_port_repair",
    name: "Charging Port Repair",
    description: "Charging port cleaning, repair, or replacement",
    price: 1999, // $19.99
    currency: "usd",
    category: "Port Repair",
    estimatedTime: "30-60 minutes",
  },
  {
    id: "water_damage_repair",
    name: "Water Damage Repair",
    description: "Professional water damage assessment and repair service",
    price: 5999, // $59.99
    currency: "usd",
    category: "Damage Repair",
    estimatedTime: "2-4 hours",
  },
  {
    id: "icloud_bypass",
    name: "iCloud Bypass Service",
    description: "Professional iCloud/Apple ID bypass service when authorized",
    price: 3999, // $39.99
    currency: "usd",
    category: "Account Services",
    estimatedTime: "1-2 hours",
  },
  {
    id: "google_bypass",
    name: "Google Account Bypass",
    description: "Professional Google Account bypass service when authorized",
    price: 3999, // $39.99
    currency: "usd",
    category: "Account Services",
    estimatedTime: "1-2 hours",
  },
  {
    id: "door_to_door_service",
    name: "Door-to-Door Service Fee",
    description: "Home service convenience fee (added to any repair service)",
    price: 1500, // $15.00
    currency: "usd",
    category: "Service",
    estimatedTime: "Varies",
  },
];

/**
 * Get a service by ID
 */
export function getServiceById(id: string): RepairService | undefined {
  return REPAIR_SERVICES.find((service) => service.id === id);
}

/**
 * Get all services in a category
 */
export function getServicesByCategory(category: string): RepairService[] {
  return REPAIR_SERVICES.filter((service) => service.category === category);
}

/**
 * Get all unique categories
 */
export function getCategories(): string[] {
  return Array.from(new Set(REPAIR_SERVICES.map((service) => service.category)));
}

/**
 * Format price for display (cents to dollars)
 */
export function formatPrice(priceInCents: number): string {
  return `$${(priceInCents / 100).toFixed(2)}`;
}
