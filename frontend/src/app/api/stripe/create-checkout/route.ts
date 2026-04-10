import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { PlanType, STRIPE_PLANS, STRIPE_API_VERSION } from '@/config/stripe-config';



// Helper to safely initialize Stripe
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    return null;
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: STRIPE_API_VERSION as any,
  });
}

// Helper to get Supabase client
function getSupabase() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Missing Supabase configuration');
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();

    // If Stripe keys are missing, return friendly message
    if (!stripe) {
      return NextResponse.json(
        { error: 'Stripe is not configured yet. Please try again later.' },
        { status: 503 }
      );
    }

    const supabase = getSupabase();

    const body = await req.json();
    const { planType, interval = 'month', userId, returnUrl } = body as {
      planType: PlanType;
      interval: 'month' | 'year';
      userId: string;
      returnUrl?: string;
    };

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
    }

    if (!STRIPE_PLANS[planType]) {
      return NextResponse.json({ error: 'Invalid plan type' }, { status: 400 });
    }

    if (planType === 'FREE') {
      return NextResponse.json(
        { error: 'Free plan does not require checkout' },
        { status: 400 }
      );
    }

    const plan = STRIPE_PLANS[planType];

    if (!plan.priceId) {
      return NextResponse.json(
        { error: 'Price ID for this plan is not configured yet' },
        { status: 400 }
      );
    }

    // Fetch existing subscription
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', userId)
      .single();

    let stripeCustomerId = subscription?.stripe_customer_id;

    // If customer doesn't exist in Stripe, create one
    if (!stripeCustomerId) {
      // Get email from profiles table
      const { data: profile } = await supabase
        .from('profiles')
        .select('email')
        .eq('id', userId)
        .single();

      if (!profile?.email) {
        return NextResponse.json(
          { error: 'User email not found' },
          { status: 400 }
        );
      }

      const customer = await stripe.customers.create({
        email: profile.email,
        metadata: { supabase_user_id: userId },
      });

      stripeCustomerId = customer.id;

      // Save Stripe customer ID in Supabase
      await supabase
        .from('subscriptions')
        .update({ stripe_customer_id: stripeCustomerId })
        .eq('user_id', userId);
    }

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      mode: 'subscription',
      line_items: [{ price: plan.priceId, quantity: 1 }],
      success_url: returnUrl
        ? `${process.env.NEXT_PUBLIC_APP_URL}${returnUrl}?session_id={CHECKOUT_SESSION_ID}`
        : `${process.env.NEXT_PUBLIC_APP_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/settings?tab=pricing`,
      metadata: {
        user_id: userId,
        plan_type: planType,
        interval: interval,
      },
      subscription_data: {
        metadata: {
          user_id: userId,
          plan_type: planType,
          interval: interval,
        },
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (error: any) {
    console.error('[Stripe Checkout] Error:', error);
    return NextResponse.json(
      { error: error.message ?? 'Checkout failed. Please try again later.' },
      { status: 500 }
    );
  }
}