import { describe, expect, it, beforeEach, vi } from "vitest";
import * as dbHelpers from "./db-helpers";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock database helpers
vi.mock("./db-helpers", () => ({
  createServiceRequest: vi.fn(),
  getAllServiceRequests: vi.fn(),
  getUserServiceRequests: vi.fn(),
  getServiceRequestById: vi.fn(),
  updateServiceRequestStatus: vi.fn(),
  uploadFile: vi.fn(),
  getServiceRequestFiles: vi.fn(),
  deleteFileUpload: vi.fn(),
}));

vi.mock("./storage", () => ({
  storagePut: vi.fn(),
}));

describe("Service Requests Router", () => {
  const mockUser = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const mockAdminUser = {
    ...mockUser,
    id: 2,
    role: "admin" as const,
  };

  const createMockContext = (user?: typeof mockUser | null): TrpcContext => ({
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as TrpcContext["res"],
  });

  describe("serviceRequests.create", () => {
    it("should create a service request with valid input", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      vi.mocked(dbHelpers.createServiceRequest).mockResolvedValueOnce({
        insertId: 1,
      } as any);

      const result = await caller.serviceRequests.create({
        name: "John Doe",
        email: "john@example.com",
        phone: "+63 991 018 9155",
        deviceType: "smartphone",
        issueDescription: "Screen is broken",
      });

      expect(result.success).toBe(true);
      expect(result.id).toBe(1);
      expect(dbHelpers.createServiceRequest).toHaveBeenCalledWith({
        userId: mockUser.id,
        name: "John Doe",
        email: "john@example.com",
        phone: "+63 991 018 9155",
        deviceType: "smartphone",
        issueDescription: "Screen is broken",
      });
    });

    it("should handle database errors gracefully", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      vi.mocked(dbHelpers.createServiceRequest).mockRejectedValueOnce(
        new Error("Database error")
      );

      await expect(
        caller.serviceRequests.create({
          name: "John Doe",
          email: "john@example.com",
          phone: "+63 991 018 9155",
          deviceType: "smartphone",
          issueDescription: "Screen is broken",
        })
      ).rejects.toThrow();
    });
  });

  describe("serviceRequests.list", () => {
    it("should return user's own requests for regular users", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      const mockRequests = [
        {
          id: 1,
          userId: mockUser.id,
          name: "John Doe",
          email: "john@example.com",
          phone: "+63 991 018 9155",
          deviceType: "smartphone",
          issueDescription: "Screen is broken",
          status: "pending" as const,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      vi.mocked(dbHelpers.getUserServiceRequests).mockResolvedValueOnce(
        mockRequests
      );

      const result = await caller.serviceRequests.list();

      expect(result).toEqual(mockRequests);
      expect(dbHelpers.getUserServiceRequests).toHaveBeenCalledWith(mockUser.id);
    });

    it("should return all requests for admin users", async () => {
      const ctx = createMockContext(mockAdminUser);
      const caller = appRouter.createCaller(ctx);

      const mockRequests = [
        {
          id: 1,
          userId: 1,
          name: "John Doe",
          email: "john@example.com",
          phone: "+63 991 018 9155",
          deviceType: "smartphone",
          issueDescription: "Screen is broken",
          status: "pending" as const,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      vi.mocked(dbHelpers.getAllServiceRequests).mockResolvedValueOnce(
        mockRequests
      );

      const result = await caller.serviceRequests.list();

      expect(result).toEqual(mockRequests);
      expect(dbHelpers.getAllServiceRequests).toHaveBeenCalled();
    });
  });

  describe("serviceRequests.updateStatus", () => {
    it("should allow admins to update status", async () => {
      const ctx = createMockContext(mockAdminUser);
      const caller = appRouter.createCaller(ctx);

      vi.mocked(dbHelpers.updateServiceRequestStatus).mockResolvedValueOnce(
        undefined
      );

      const result = await caller.serviceRequests.updateStatus({
        id: 1,
        status: "in_progress",
      });

      expect(result.success).toBe(true);
      expect(dbHelpers.updateServiceRequestStatus).toHaveBeenCalledWith(
        1,
        "in_progress"
      );
    });

    it("should deny non-admins from updating status", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      await expect(
        caller.serviceRequests.updateStatus({
          id: 1,
          status: "in_progress",
        })
      ).rejects.toThrow("Only admins can update service request status");
    });
  });

  describe("files.getByServiceRequest", () => {
    it("should retrieve files for a service request", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      const mockFiles = [
        {
          id: 1,
          serviceRequestId: 1,
          fileName: "photo.jpg",
          fileKey: "service-requests/1/photo.jpg",
          fileUrl: "/manus-storage/service-requests/1/photo.jpg",
          mimeType: "image/jpeg",
          fileSize: 1024,
          uploadedBy: mockUser.id,
          createdAt: new Date(),
        },
      ];

      vi.mocked(dbHelpers.getServiceRequestFiles).mockResolvedValueOnce(
        mockFiles
      );

      const result = await caller.files.getByServiceRequest({
        serviceRequestId: 1,
      });

      expect(result).toEqual(mockFiles);
      expect(dbHelpers.getServiceRequestFiles).toHaveBeenCalledWith(1);
    });
  });

  describe("files.delete", () => {
    it("should allow admins to delete files", async () => {
      const ctx = createMockContext(mockAdminUser);
      const caller = appRouter.createCaller(ctx);

      vi.mocked(dbHelpers.deleteFileUpload).mockResolvedValueOnce(undefined);

      const result = await caller.files.delete({ id: 1 });

      expect(result.success).toBe(true);
      expect(dbHelpers.deleteFileUpload).toHaveBeenCalledWith(1);
    });

    it("should deny non-admins from deleting files", async () => {
      const ctx = createMockContext(mockUser);
      const caller = appRouter.createCaller(ctx);

      await expect(caller.files.delete({ id: 1 })).rejects.toThrow(
        "Only admins can delete files"
      );
    });
  });
});
