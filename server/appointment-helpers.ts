import { eq, and, gte, lte, desc } from "drizzle-orm";
import { appointments, availabilitySlots, InsertAppointment, InsertAvailabilitySlot } from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Create a new appointment
 */
export async function createAppointment(appointmentData: InsertAppointment) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(appointments).values(appointmentData);
  return result;
}

/**
 * Get appointment by ID
 */
export async function getAppointmentById(appointmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db
    .select()
    .from(appointments)
    .where(eq(appointments.id, appointmentId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Get all appointments for a user
 */
export async function getUserAppointments(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(appointments)
    .where(eq(appointments.userId, userId))
    .orderBy(desc(appointments.appointmentDate));
}

/**
 * Get all appointments (admin)
 */
export async function getAllAppointments() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(appointments)
    .orderBy(desc(appointments.appointmentDate));
}

/**
 * Get appointments for a specific date
 */
export async function getAppointmentsByDate(date: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(appointments)
    .where(eq(appointments.appointmentDate, new Date(date)))
    .orderBy(appointments.appointmentTime);
}

/**
 * Update appointment status
 */
export async function updateAppointmentStatus(appointmentId: number, status: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(appointments)
    .set({ status: status as any })
    .where(eq(appointments.id, appointmentId));
}

/**
 * Update appointment details
 */
export async function updateAppointment(appointmentId: number, updates: Partial<InsertAppointment>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(appointments)
    .set(updates)
    .where(eq(appointments.id, appointmentId));
}

/**
 * Cancel appointment
 */
export async function cancelAppointment(appointmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(appointments)
    .set({ status: "canceled" })
    .where(eq(appointments.id, appointmentId));
}

/**
 * Create availability slot
 */
export async function createAvailabilitySlot(slotData: InsertAvailabilitySlot) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(availabilitySlots).values(slotData);
  return result;
}

/**
 * Get availability slots for a date
 */
export async function getAvailabilitySlotsByDate(date: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.date, date))
    .orderBy(availabilitySlots.startTime);
}

/**
 * Get available slots (not fully booked)
 */
export async function getAvailableSlots(date: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return await db
    .select()
    .from(availabilitySlots)
    .where(
      and(
        eq(availabilitySlots.date, date),
        eq(availabilitySlots.isAvailable, 1),
        lte(availabilitySlots.currentBookings, availabilitySlots.maxAppointments)
      )
    )
    .orderBy(availabilitySlots.startTime);
}

/**
 * Update availability slot
 */
export async function updateAvailabilitySlot(slotId: number, updates: Partial<InsertAvailabilitySlot>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(availabilitySlots)
    .set(updates)
    .where(eq(availabilitySlots.id, slotId));
}

/**
 * Increment current bookings for a slot
 */
export async function incrementSlotBookings(slotId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const slot = await db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, slotId))
    .limit(1);

  if (slot.length > 0) {
    const newBookings = (slot[0].currentBookings || 0) + 1;
    await db
      .update(availabilitySlots)
      .set({ currentBookings: newBookings })
      .where(eq(availabilitySlots.id, slotId));
  }
}

/**
 * Decrement current bookings for a slot
 */
export async function decrementSlotBookings(slotId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const slot = await db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, slotId))
    .limit(1);

  if (slot.length > 0) {
    const newBookings = Math.max(0, (slot[0].currentBookings || 0) - 1);
    await db
      .update(availabilitySlots)
      .set({ currentBookings: newBookings })
      .where(eq(availabilitySlots.id, slotId));
  }
}
