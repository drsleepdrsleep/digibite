import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as dbHelpers from "./db-helpers";
import * as stripeHelpers from "./stripe-helpers";
import * as appointmentHelpers from "./appointment-helpers";
import { storagePut } from "./storage";
import { TRPCError } from "@trpc/server";
import { REPAIR_SERVICES, getServiceById } from "./products";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  serviceRequests: router({
    create: publicProcedure
      .input(
        z.object({
          name: z.string().min(1),
          email: z.string().email(),
          phone: z.string().min(1),
          deviceType: z.string().min(1),
          issueDescription: z.string().min(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          const result = await dbHelpers.createServiceRequest({
            userId: ctx.user?.id,
            ...input,
          });
          return { success: true, id: (result as any).insertId };
        } catch (error) {
          console.error("Failed to create service request:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create service request",
          });
        }
      }),

    list: protectedProcedure.query(async ({ ctx }) => {
      try {
        if (ctx.user?.role === "admin") {
          return await dbHelpers.getAllServiceRequests();
        } else {
          return await dbHelpers.getUserServiceRequests(ctx.user!.id);
        }
      } catch (error) {
        console.error("Failed to list service requests:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to list service requests",
        });
      }
    }),

    updateStatus: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          status: z.enum(["pending", "in_progress", "completed", "cancelled"]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user?.role !== "admin") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only admins can update service request status",
          });
        }
        await dbHelpers.updateServiceRequestStatus(input.id, input.status);
        return { success: true };
      }),
  }),

  files: router({
    upload: publicProcedure
      .input(
        z.object({
          serviceRequestId: z.number(),
          fileName: z.string(),
          fileData: z.instanceof(Uint8Array),
          mimeType: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          const { key, url } = await storagePut(
            `service-requests/${input.serviceRequestId}/${input.fileName}`,
            input.fileData,
            input.mimeType
          );

          const fileKey = key;

          await dbHelpers.uploadFile({
            serviceRequestId: input.serviceRequestId,
            fileName: input.fileName,
            fileKey,
            fileUrl: url,
            mimeType: input.mimeType,
            fileSize: input.fileData.length,
            uploadedBy: ctx.user?.id,
          });

          return { success: true, url };
        } catch (error) {
          console.error("Failed to upload file:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to upload file",
          });
        }
      }),

    getByServiceRequest: publicProcedure
      .input(z.object({ serviceRequestId: z.number() }))
      .query(async ({ input }) => {
        return await dbHelpers.getServiceRequestFiles(input.serviceRequestId);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user?.role !== "admin") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only admins can delete files",
          });
        }
        await dbHelpers.deleteFileUpload(input.id);
        return { success: true };
      }),
  }),

  products: router({
    list: publicProcedure.query(() => {
      return REPAIR_SERVICES.map((service) => ({
        id: service.id,
        name: service.name,
        description: service.description,
        price: service.price,
        currency: service.currency,
        category: service.category,
        estimatedTime: service.estimatedTime,
      }));
    }),

    getById: publicProcedure
      .input(z.object({ id: z.string() }))
      .query(({ input }) => {
        const service = getServiceById(input.id);
        if (!service) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Service not found",
          });
        }
        return service;
      }),
  }),

  payments: router({
    createCheckoutSession: publicProcedure
      .input(
        z.object({
          serviceId: z.string(),
          quantity: z.number().int().min(1).default(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          const service = getServiceById(input.serviceId);
          if (!service) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Service not found",
            });
          }

          const origin = ctx.req.headers.origin || "http://localhost:3000";
          const totalAmount = service.price * input.quantity;

          // Create checkout session
          const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            line_items: [
              {
                price_data: {
                  currency: service.currency,
                  product_data: {
                    name: service.name,
                    description: service.description,
                  },
                  unit_amount: service.price,
                },
                quantity: input.quantity,
              },
            ],
            mode: "payment",
            success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/payment-canceled`,
            customer_email: ctx.user?.email || undefined,
            client_reference_id: ctx.user?.id.toString(),
            metadata: {
              user_id: ctx.user?.id?.toString() || "guest",
              customer_email: ctx.user?.email || "",
              customer_name: ctx.user?.name || "",
              service_id: service.id,
              service_name: service.name,
            },
            allow_promotion_codes: true,
          });

          if (!session.url) {
            throw new Error("Failed to create checkout session URL");
          }

          // Create order record
          await stripeHelpers.createOrder({
            userId: ctx.user?.id,
            stripePaymentIntentId: (session.payment_intent?.toString() || "") as string,
            stripeCheckoutSessionId: session.id as string | undefined,
            amount: totalAmount,
            currency: service.currency,
            status: "pending",
            serviceId: service.id,
            serviceName: service.name,
            customerEmail: ctx.user?.email || "",
            customerName: ctx.user?.name,
            metadata: JSON.stringify({
              quantity: input.quantity,
            }),
          });

          return {
            success: true,
            checkoutUrl: session.url,
            sessionId: session.id,
          };
        } catch (error) {
          console.error("Failed to create checkout session:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create checkout session",
          });
        }
      }),

    getOrderHistory: protectedProcedure.query(async ({ ctx }) => {
      try {
        const orders = await stripeHelpers.getUserOrders(ctx.user!.id);
        return orders.map((order) => ({
          id: order.id,
          serviceName: order.serviceName,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          createdAt: order.createdAt,
        }));
      } catch (error) {
        console.error("Failed to get order history:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to get order history",
        });
      }
    }),

    getOrderById: publicProcedure
      .input(z.object({ orderId: z.number() }))
      .query(async ({ input }) => {
        try {
          const order = await stripeHelpers.getOrderById(input.orderId);
          if (!order) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Order not found",
            });
          }
          return order;
        } catch (error) {
          console.error("Failed to get order:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to get order",
          });
        }
      }),
  }),

  appointments: router({
    create: protectedProcedure
      .input(
        z.object({
          serviceId: z.string(),
          appointmentDate: z.string(),
          appointmentTime: z.string(),
          deviceType: z.string().optional(),
          issueDescription: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          const service = getServiceById(input.serviceId);
          if (!service) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Service not found",
            });
          }

          const result = await appointmentHelpers.createAppointment({
            userId: ctx.user!.id,
            serviceId: input.serviceId,
            serviceName: service.name,
            customerName: ctx.user!.name || "",
            customerEmail: ctx.user!.email || "",
            customerPhone: "",
            deviceType: input.deviceType,
            issueDescription: input.issueDescription,
            appointmentDate: new Date(input.appointmentDate),
            appointmentTime: input.appointmentTime,
            status: "pending",
          });

          return {
            success: true,
            appointmentId: (result as any).insertId,
          };
        } catch (error) {
          console.error("Failed to create appointment:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create appointment",
          });
        }
      }),

    getMyAppointments: protectedProcedure.query(async ({ ctx }) => {
      try {
        const appointments = await appointmentHelpers.getUserAppointments(ctx.user!.id);
        return appointments;
      } catch (error) {
        console.error("Failed to get appointments:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to get appointments",
        });
      }
    }),

    getAll: protectedProcedure.query(async ({ ctx }) => {
      try {
        if (ctx.user?.role !== "admin") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only admins can view all appointments",
          });
        }
        const appointments = await appointmentHelpers.getAllAppointments();
        return appointments;
      } catch (error) {
        console.error("Failed to get all appointments:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to get appointments",
        });
      }
    }),

    updateStatus: protectedProcedure
      .input(
        z.object({
          appointmentId: z.number(),
          status: z.enum(["pending", "confirmed", "completed", "canceled", "no_show"]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          if (ctx.user?.role !== "admin") {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "Only admins can update appointments",
            });
          }
          await appointmentHelpers.updateAppointmentStatus(input.appointmentId, input.status);
          return { success: true };
        } catch (error) {
          console.error("Failed to update appointment:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to update appointment",
          });
        }
      }),

    cancel: protectedProcedure
      .input(z.object({ appointmentId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        try {
          const appointment = await appointmentHelpers.getAppointmentById(input.appointmentId);
          if (!appointment) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Appointment not found",
            });
          }
          if (appointment.userId !== ctx.user!.id && ctx.user?.role !== "admin") {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You can only cancel your own appointments",
            });
          }
          await appointmentHelpers.cancelAppointment(input.appointmentId);
          return { success: true };
        } catch (error) {
          console.error("Failed to cancel appointment:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to cancel appointment",
          });
        }
      }),

    getAvailableSlots: publicProcedure
      .input(z.object({ date: z.string() }))
      .query(async ({ input }) => {
        try {
          const slots = await appointmentHelpers.getAvailableSlots(input.date);
          return slots.map((slot: any) => ({
            id: slot.id,
            startTime: slot.startTime,
            endTime: slot.endTime,
            availableSpots: Math.max(0, (slot.maxAppointments || 1) - (slot.currentBookings || 0)),
          }));
        } catch (error) {
          console.error("Failed to get available slots:", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to get available slots",
          });
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
