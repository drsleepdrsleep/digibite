import { describe, it, expect, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(user?: Partial<AuthenticatedUser>): TrpcContext {
  const defaultUser: AuthenticatedUser = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  return {
    user: user ? { ...defaultUser, ...user } : undefined,
    req: {
      protocol: "https",
      headers: {
        origin: "http://localhost:3000",
      },
    } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("Stripe Payment Integration", () => {
  describe("products.list", () => {
    it("should return all repair services", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const services = await caller.products.list();

      expect(services).toBeDefined();
      expect(Array.isArray(services)).toBe(true);
      expect(services.length).toBeGreaterThan(0);

      const service = services[0];
      expect(service).toHaveProperty("id");
      expect(service).toHaveProperty("name");
      expect(service).toHaveProperty("price");
      expect(service).toHaveProperty("currency");
      expect(service).toHaveProperty("category");
    });

    it("should include LCD replacement service", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const services = await caller.products.list();
      const lcdService = services.find((s) => s.id === "lcd_replacement");

      expect(lcdService).toBeDefined();
      expect(lcdService?.name).toBe("LCD Screen Replacement");
      expect(lcdService?.price).toBe(4999); // $49.99
    });

    it("should include battery replacement service", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const services = await caller.products.list();
      const batteryService = services.find((s) => s.id === "battery_replacement");

      expect(batteryService).toBeDefined();
      expect(batteryService?.name).toBe("Battery Replacement");
      expect(batteryService?.price).toBe(2999); // $29.99
    });
  });

  describe("products.getById", () => {
    it("should return a specific service by ID", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const service = await caller.products.getById({ id: "lcd_replacement" });

      expect(service).toBeDefined();
      expect(service.id).toBe("lcd_replacement");
      expect(service.name).toBe("LCD Screen Replacement");
    });

    it("should throw error for non-existent service", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.products.getById({ id: "non_existent_service" })
      ).rejects.toThrow("Service not found");
    });
  });

  describe("payments.getOrderHistory", () => {
    it("should be callable for authenticated users", async () => {
      // This test verifies the procedure exists and is callable
      // Actual order retrieval requires database setup
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      // The procedure should be defined and callable
      expect(caller.payments.getOrderHistory).toBeDefined();
    });
  });

  describe("payments.getOrderById", () => {
    it("should throw error for non-existent order", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.payments.getOrderById({ orderId: 99999 })
      ).rejects.toThrow("Failed to get order");
    });
  });

  describe("Service pricing", () => {
    it("should have correct pricing for all services", async () => {
      const ctx = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const services = await caller.products.list();

      const expectedPrices: Record<string, number> = {
        lcd_replacement: 4999,
        battery_replacement: 2999,
        charging_port_repair: 1999,
        water_damage_repair: 5999,
        icloud_bypass: 3999,
        google_bypass: 3999,
        door_to_door_service: 1500,
      };

      for (const [serviceId, expectedPrice] of Object.entries(expectedPrices)) {
        const service = services.find((s) => s.id === serviceId);
        expect(service?.price).toBe(expectedPrice);
      }
    });
  });
});
