'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Wallet,
  TrendingUp,
  Eye,
  RefreshCw,
  ArrowDown,
  ArrowUp,
  ArrowLeftRight,
  Clock,
  Bitcoin,
} from 'lucide-react';

/** Reference / demo wallet layout (light shadcn + Tailwind). */
export default function WalletCard() {
  return (
    <div className="mx-auto max-w-md">
      <Card className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="space-y-6">
          <div className="space-y-3">
            <Card className="rounded-2xl border border-pink-300/50 bg-gradient-to-r from-pink-200 to-rose-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/10">
                    <Wallet className="h-4 w-4 text-gray-700" />
                  </div>
                  <span className="font-medium text-gray-800">Funding</span>
                </div>
                <span className="font-semibold text-gray-800">$243,940.03</span>
              </div>
            </Card>

            <Card className="rounded-2xl border border-purple-300/50 bg-gradient-to-r from-purple-200 to-indigo-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/10">
                    <TrendingUp className="h-4 w-4 text-gray-700" />
                  </div>
                  <span className="font-medium text-gray-800">Unified Trading</span>
                </div>
                <span className="font-semibold text-gray-800">$310,495.50</span>
              </div>
            </Card>
          </div>

          <div className="space-y-4 rounded-2xl border border-gray-100 bg-white px-2 py-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100">
                  <div className="h-3 w-3 rounded-full bg-gray-400" />
                </div>
                <span className="font-medium text-gray-600">Total Balance</span>
                <Eye className="h-4 w-4 text-gray-400" aria-hidden />
              </div>
              <RefreshCw className="h-5 w-5 text-gray-400" aria-hidden />
            </div>

            <div className="space-y-2">
              <div className="text-4xl font-bold text-gray-900">$534,435.53</div>
              <div className="flex items-center gap-2 text-orange-500">
                <Bitcoin className="h-4 w-4" aria-hidden />
                <span className="font-medium">9.300554 BTC</span>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button className="h-12 flex-1 gap-2 rounded-2xl border border-pink-600 bg-pink-500 text-white hover:bg-pink-600">
              <ArrowDown className="h-4 w-4" aria-hidden />
              Deposit
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-12 flex-1 gap-2 rounded-2xl border border-gray-300 bg-gray-200 text-gray-700 hover:bg-gray-300"
            >
              <ArrowUp className="h-4 w-4" aria-hidden />
              Withdraw
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-12 w-12 rounded-2xl border border-gray-300 bg-gray-200 hover:bg-gray-300"
            >
              <ArrowLeftRight className="h-4 w-4 text-gray-700" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-12 w-12 rounded-2xl border border-gray-300 bg-gray-200 hover:bg-gray-300"
            >
              <Clock className="h-4 w-4 text-gray-700" aria-hidden />
            </Button>
          </div>

          <div className="space-y-1 pt-2">
            <div className="flex items-center gap-4 rounded-2xl border border-gray-100 p-3 transition-colors hover:bg-gray-50">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-pink-200 bg-pink-100">
                <Wallet className="h-6 w-6 text-pink-600" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-gray-900">Funding Account</h3>
                <p className="text-sm text-gray-500">Manage your funding account</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-gray-100 p-3 transition-colors hover:bg-gray-50">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-200 bg-purple-100">
                <TrendingUp className="h-6 w-6 text-purple-600" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-gray-900">Unified Trading Account</h3>
                <p className="text-sm text-gray-500">Manage your trading account</p>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
