import { eq } from "drizzle-orm";
import { orders, payments, InsertOrder, InsertPayment } from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Create a new order in the database
 */
export async function createOrder(orderData: InsertOrder) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(orders).values(orderData);
  return result;
}

/**
 * Get order by Stripe Payment Intent ID
 */
export async function getOrderByPaymentIntentId(paymentIntentId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, paymentIntentId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Get order by ID
 */
export async function getOrderById(orderId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Get all orders for a user
 */
export async function getUserOrders(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId));
}

/**
 * Update order status
 */
export async function updateOrderStatus(orderId: number, status: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(orders)
    .set({ status: status as any })
    .where(eq(orders.id, orderId));
}

/**
 * Create a payment record
 */
export async function createPayment(paymentData: InsertPayment) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(payments).values(paymentData);
  return result;
}

/**
 * Get payment by order ID
 */
export async function getPaymentByOrderId(orderId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Update payment status
 */
export async function updatePaymentStatus(
  paymentId: number,
  status: string,
  receiptUrl?: string,
  failureReason?: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const updateData: any = { status };
  if (receiptUrl) updateData.receiptUrl = receiptUrl;
  if (failureReason) updateData.failureReason = failureReason;

  await db
    .update(payments)
    .set(updateData)
    .where(eq(payments.id, paymentId));
}
