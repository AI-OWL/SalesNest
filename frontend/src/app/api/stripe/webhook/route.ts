import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { getPlanTypeFromPriceId, STRIPE_API_VERSION } from '@/config/stripe-config';


// Initialize inside the function to prevent build-time errors

// Helper to get Stripe client
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: STRIPE_API_VERSION as any,
  });
}

// Helper to get Supabase client
function getSupabase() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase configuration is missing');
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

// Main webhook handler
export async function POST(req: NextRequest) {
  // Initialize clients inside the function
  const stripe = getStripe();
  const supabase = getSupabase();

  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature');

  if (!signature) {
    console.error('[Stripe Webhook] No signature found');
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET not configured');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err: any) {
    console.error('[Stripe Webhook] Signature verification failed:', err.message);
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${err.message}` },
      { status: 400 }
    );
  }

  console.log('[Stripe Webhook] Event received:', event.type);

  try {
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await handleSubscriptionUpdate(event.data.object as Stripe.Subscription, supabase);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription, supabase);
        break;

      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object as Stripe.Invoice, supabase);
        break;

      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object as Stripe.Invoice, supabase);
        break;

      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      default:
        console.log('[Stripe Webhook] Unhandled event type:', event.type);
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error('[Stripe Webhook] Error processing event:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// === HANDLER FUNCTIONS ===

async function handleSubscriptionUpdate(subscription: Stripe.Subscription, supabase: any) {
  console.log('[Stripe Webhook] Processing subscription update:', subscription.id);

  const customerId = subscription.customer as string;
  const priceId = subscription.items.data[0]?.price.id;
  const planType = getPlanTypeFromPriceId(priceId) || 'FREE';

  const sub = subscription as any;

  const subscriptionData = {
    stripe_subscription_id: subscription.id,
    stripe_customer_id: customerId,
    plan_type: planType,
    status: subscription.status as 'active' | 'canceled' | 'past_due' | 'trialing',
    current_period_start: sub.current_period_start
      ? new Date(sub.current_period_start * 1000).toISOString()
      : null,
    current_period_end: sub.current_period_end
      ? new Date(sub.current_period_end * 1000).toISOString()
      : null,
    cancel_at_period_end: sub.cancel_at_period_end || false,
    canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
  };

  const { data: existingSub, error: selectError } = await supabase
    .from('subscriptions')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (selectError) {
    console.error('[Stripe Webhook] Error fetching subscription:', selectError);
    throw selectError;
  }

  if (existingSub) {
    const { error } = await supabase
      .from('subscriptions')
      .update(subscriptionData)
      .eq('stripe_customer_id', customerId);

    if (error) {
      console.error('[Stripe Webhook] Error updating subscription:', error);
      throw error;
    }

    console.log('[Stripe Webhook] Subscription updated successfully');
  } else {
    console.error('[Stripe Webhook] No user found for customer:', customerId);
    throw new Error(`No subscription found for Stripe customer: ${customerId}`);
  }
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription, supabase: any) {
  console.log('[Stripe Webhook] Processing subscription deletion:', subscription.id);

  const customerId = subscription.customer as string;

  const { error } = await supabase
    .from('subscriptions')
    .update({
      plan_type: 'FREE',
      status: 'canceled',
      stripe_subscription_id: null,
      canceled_at: new Date().toISOString(),
    })
    .eq('stripe_customer_id', customerId);

  if (error) {
    console.error('[Stripe Webhook] Error handling subscription deletion:', error);
    throw error;
  }

  console.log('[Stripe Webhook] Subscription downgraded to FREE');
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice, supabase: any) {
  console.log('[Stripe Webhook] Payment succeeded for invoice:', invoice.id);

  const inv = invoice as any;
  const subscriptionId =
    typeof inv.subscription === 'string' ? inv.subscription : inv.subscription?.id;

  if (!subscriptionId) {
    console.log('[Stripe Webhook] No subscription ID found on invoice');
    return;
  }

  const { error } = await supabase
    .from('subscriptions')
    .update({ status: 'active' })
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    console.error('[Stripe Webhook] Error updating payment status:', error);
    throw error;
  }

  console.log('[Stripe Webhook] Subscription status updated to active');
}

async function handlePaymentFailed(invoice: Stripe.Invoice, supabase: any) {
  console.log('[Stripe Webhook] Payment failed for invoice:', invoice.id);

  const inv = invoice as any;
  const subscriptionId =
    typeof inv.subscription === 'string' ? inv.subscription : inv.subscription?.id;

  if (!subscriptionId) {
    console.log('[Stripe Webhook] No subscription ID found on invoice');
    return;
  }

  const { error } = await supabase
    .from('subscriptions')
    .update({ status: 'past_due' })
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    console.error('[Stripe Webhook] Error updating payment failure status:', error);
    throw error;
  }

  console.log('[Stripe Webhook] Subscription marked as past_due');
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  console.log('[Stripe Webhook] Checkout completed:', session.id);
  console.log('[Stripe Webhook] Subscription will be updated via subscription.created event');
}