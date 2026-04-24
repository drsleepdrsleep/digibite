import Stripe from "stripe";
import { Request, Response } from "express";
import * as stripeHelpers from "../stripe-helpers";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";

/**
 * Handle Stripe webhook events
 * This function processes payment events from Stripe
 */
export async function handleStripeWebhook(req: Request, res: Response) {
  const sig = req.headers["stripe-signature"] as string;

  if (!sig) {
    console.error("[Webhook] Missing stripe-signature header");
    return res.status(400).json({ error: "Missing stripe-signature header" });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err: any) {
    console.error("[Webhook] Signature verification failed:", err.message);
    return res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }

  // Handle test events for development
  if (event.id.startsWith("evt_test_")) {
    console.log("[Webhook] Test event detected, returning verification response");
    return res.json({ verified: true });
  }

  try {
    // Handle different event types
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      case "payment_intent.succeeded":
        await handlePaymentIntentSucceeded(event.data.object as Stripe.PaymentIntent);
        break;

      case "payment_intent.payment_failed":
        await handlePaymentIntentFailed(event.data.object as Stripe.PaymentIntent);
        break;

      case "charge.refunded":
        await handleChargeRefunded(event.data.object as Stripe.Charge);
        break;

      default:
        console.log(`[Webhook] Unhandled event type: ${event.type}`);
    }

    res.json({ received: true });
  } catch (error) {
    console.error("[Webhook] Error processing event:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}

/**
 * Handle checkout.session.completed event
 */
async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
  console.log("[Webhook] Processing checkout.session.completed:", session.id);

  try {
    // Find the order by checkout session ID
    // In a real implementation, you'd query the database
    // For now, we'll update based on payment intent
    if (session.payment_intent) {
      const paymentIntentId = typeof session.payment_intent === "string" 
        ? session.payment_intent 
        : (session.payment_intent as any).id;

      const order = await stripeHelpers.getOrderByPaymentIntentId(paymentIntentId);
      if (order) {
        // Update order status to succeeded
        await stripeHelpers.updateOrderStatus(order.id, "succeeded");
        console.log(`[Webhook] Updated order ${order.id} to succeeded`);
      }
    }
  } catch (error) {
    console.error("[Webhook] Error handling checkout.session.completed:", error);
    throw error;
  }
}

/**
 * Handle payment_intent.succeeded event
 */
async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent) {
  console.log("[Webhook] Processing payment_intent.succeeded:", paymentIntent.id);

  try {
    const order = await stripeHelpers.getOrderByPaymentIntentId(paymentIntent.id);
    if (order) {
      // Create payment record
      const charges = (paymentIntent as any).charges?.data || [];
      await stripeHelpers.createPayment({
        orderId: order.id,
        stripeChargeId: charges[0]?.id,
        stripePaymentMethodId: paymentIntent.payment_method?.toString(),
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: "succeeded",
        receiptUrl: charges[0]?.receipt_url,
      });

      // Update order status
      await stripeHelpers.updateOrderStatus(order.id, "succeeded");
      console.log(`[Webhook] Updated order ${order.id} with payment record`);
    }
  } catch (error) {
    console.error("[Webhook] Error handling payment_intent.succeeded:", error);
    throw error;
  }
}

/**
 * Handle payment_intent.payment_failed event
 */
async function handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent) {
  console.log("[Webhook] Processing payment_intent.payment_failed:", paymentIntent.id);

  try {
    const order = await stripeHelpers.getOrderByPaymentIntentId(paymentIntent.id);
    if (order) {
      // Create failed payment record
      const charges = (paymentIntent as any).charges?.data || [];
      await stripeHelpers.createPayment({
        orderId: order.id,
        stripeChargeId: charges[0]?.id,
        stripePaymentMethodId: paymentIntent.payment_method?.toString(),
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: "failed",
        failureReason: paymentIntent.last_payment_error?.message,
      });

      // Update order status
      await stripeHelpers.updateOrderStatus(order.id, "failed");
      console.log(`[Webhook] Updated order ${order.id} to failed`);
    }
  } catch (error) {
    console.error("[Webhook] Error handling payment_intent.payment_failed:", error);
    throw error;
  }
}

/**
 * Handle charge.refunded event
 */
async function handleChargeRefunded(charge: Stripe.Charge) {
  console.log("[Webhook] Processing charge.refunded:", charge.id);

  try {
    // Find order by payment intent
    if (charge.payment_intent) {
      const paymentIntentId = typeof charge.payment_intent === "string"
        ? charge.payment_intent
        : charge.payment_intent.id;

      const order = await stripeHelpers.getOrderByPaymentIntentId(paymentIntentId);
      if (order) {
        // Update order status to canceled (refunded)
        await stripeHelpers.updateOrderStatus(order.id, "canceled");
        console.log(`[Webhook] Updated order ${order.id} to canceled (refunded)`);
      }
    }
  } catch (error) {
    console.error("[Webhook] Error handling charge.refunded:", error);
    throw error;
  }
}
