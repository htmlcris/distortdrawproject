import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireOwnerApi } from '@/lib/supabase/admin-api';
import {
  aggregateFinancialSummary,
  PRODUCTION_COST_TEMPLATE,
  type ExpenseRow,
  type FinancialSnapshotRow,
} from '@/lib/finances';

const EXPENSE_CATEGORIES = [
  'SUPPLIER_TRANSPORT',
  'PACKAGING_LABELS',
  'ADVERTISING',
  'TOOLS_SOFTWARE',
  'DESIGN_LABOR',
  'WORKSHOP_MAINTENANCE',
  'GENERAL_OVERHEAD',
  'OTHER',
] as const;

const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().positive().max(100000),
  description: z.string().trim().min(3).max(400),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET() {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  const [snapRes, expRes] = await Promise.all([
    auth.supabase
      .from('order_financial_snapshots')
      .select('*')
      .order('finalized_at', { ascending: false })
      .limit(200),
    auth.supabase
      .from('expenses')
      .select('*')
      .order('expense_date', { ascending: false })
      .limit(200),
  ]);

  if (snapRes.error || expRes.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar la información financiera.' },
      { status: 500 }
    );
  }

  const snapshots = (snapRes.data || []) as FinancialSnapshotRow[];
  const expenses = (expRes.data || []) as ExpenseRow[];
  const summary = aggregateFinancialSummary(snapshots, expenses);

  return NextResponse.json({
    summary,
    snapshots,
    expenses,
    costTemplate: PRODUCTION_COST_TEMPLATE,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos de gasto inválidos.' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('expenses')
    .insert({
      category: parsed.data.category,
      amount: parsed.data.amount,
      description: parsed.data.description,
      expense_date: parsed.data.expenseDate || new Date().toISOString().slice(0, 10),
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'No se pudo registrar el gasto operativo.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ expense: data }, { status: 201 });
}
