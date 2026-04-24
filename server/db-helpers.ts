import { eq } from "drizzle-orm";
import { fileUploads, serviceRequests, type InsertServiceRequest, type InsertFileUpload } from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Create a new service request
 */
export async function createServiceRequest(data: InsertServiceRequest) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(serviceRequests).values(data);
  return result;
}

/**
 * Get all service requests (admin only)
 */
export async function getAllServiceRequests() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db.select().from(serviceRequests).orderBy(serviceRequests.createdAt);
}

/**
 * Get service requests by user ID
 */
export async function getUserServiceRequests(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(serviceRequests)
    .where(eq(serviceRequests.userId, userId))
    .orderBy(serviceRequests.createdAt);
}

/**
 * Get a single service request by ID
 */
export async function getServiceRequestById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

/**
 * Update service request status
 */
export async function updateServiceRequestStatus(id: number, status: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .update(serviceRequests)
    .set({ status: status as any, updatedAt: new Date() })
    .where(eq(serviceRequests.id, id));
}

/**
 * Upload a file for a service request
 */
export async function uploadFile(data: InsertFileUpload) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db.insert(fileUploads).values(data);
}

/**
 * Get files for a service request
 */
export async function getServiceRequestFiles(serviceRequestId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(fileUploads)
    .where(eq(fileUploads.serviceRequestId, serviceRequestId))
    .orderBy(fileUploads.createdAt);
}

/**
 * Delete a file upload
 */
export async function deleteFileUpload(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db.delete(fileUploads).where(eq(fileUploads.id, id));
}
