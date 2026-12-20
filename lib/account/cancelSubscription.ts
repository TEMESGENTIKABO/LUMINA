import Stripe from "stripe";

/**
 * Cancels a Stripe subscription immediately. Returns null on success (or when
 * there is nothing to cancel) and an error message when it must NOT be ignored.
 * Assumes the standard STRIPE_SECRET_KEY env var — change it if yours differs.
 */
export async function cancelSubscription(
  subscriptionId?: string | null,
): Promise<string | null> {
  if (!subscriptionId) return null;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  try {
    await new Stripe(key).subscriptions.cancel(subscriptionId);
    return null;
  } catch (e) {
    // Already cancelled or no longer exists → nothing left to stop.
    if ((e as { code?: string }).code === "resource_missing") return null;
    return "We couldn't cancel your membership, so your account was not deleted. Please try again or contact support.";
  }
}
