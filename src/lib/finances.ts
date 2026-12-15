/**
 * Motor financiero de DISTORTDRAW STUDIO (Etapa 8).
 *
 * Reglas contables obligatorias:
 * 1. El envío cobrado al cliente (shippingFeeCollected) NUNCA se contabiliza como ingreso de prenda.
 * 2. El transporte de proveedor (supplierFreightAllocated) es costo de producción, distinto al flete de entrega al cliente (shippingActualCost).
 * 3. Los snapshots de pedidos históricos son inmutables.
 */

export interface FinancialSnapshotRow {
  id: string;
  order_id: string;
  gross_items_income: number;
  shipping_fee_collected: number;
  direct_garment_cost: number;
  direct_print_cost: number;
  packaging_labels_cost: number;
  supplier_freight_allocated: number;
  design_labor_cost: number;
  shipping_actual_cost: number;
  net_profit: number;
  finalized_at: string;
}

export interface ExpenseRow {
  id: string;
  category: string;
  amount: number;
  description: string;
  expense_date: string;
}

export interface CostTemplateItem {
  garmentId: 'camiseta-clasica' | 'camiseta-oversize' | 'hoodie-clasico' | 'hoodie-oversize';
  garmentName: string;
  officialSalePrice: number;
  referenceBatchUnits: number;
  referenceGarmentCost: number;
  referencePrintCost: number;
  referenceMaquilaCost: number;
  referencePackagingCost: number;
  referenceDesignLabor: number;
  referenceSupplierFreight: number;
  referenceTotalCost: number;
}

/**
 * Plantilla de referencia de los 6 componentes de producción según
 * `ALEXIS_Plantilla_Multiproducto_Costos_CORREGIDA.xlsx` (hoja `Detalle costos`).
 *
 * - `referenceSupplierFreight` es flete de abastecimiento/proveedor (5.50/6, 5.50, 5.50/3, 5.50),
 *   NUNCA el flete courier Sendifico cobrado al cliente.
 * - `officialSalePrice` conserva estrictamente los precios comerciales vigentes ($25, $35, $44.99, $49.99).
 */
export const PRODUCTION_COST_TEMPLATE: CostTemplateItem[] = [
  {
    garmentId: 'camiseta-clasica',
    garmentName: 'Camiseta Clásica',
    officialSalePrice: 25.0,
    referenceBatchUnits: 6,
    referenceGarmentCost: 4.75,
    referencePrintCost: 6.75,
    referenceMaquilaCost: 2.25,
    referencePackagingCost: 0.1,
    referenceDesignLabor: 2.0,
    referenceSupplierFreight: 0.9167,
    referenceTotalCost: 16.7667,
  },
  {
    garmentId: 'camiseta-oversize',
    garmentName: 'Camiseta Oversize',
    officialSalePrice: 35.0,
    referenceBatchUnits: 1,
    referenceGarmentCost: 8.0,
    referencePrintCost: 8.5,
    referenceMaquilaCost: 2.25,
    referencePackagingCost: 0.1,
    referenceDesignLabor: 2.0,
    referenceSupplierFreight: 5.5,
    referenceTotalCost: 26.35,
  },
  {
    garmentId: 'hoodie-clasico',
    garmentName: 'Hoodie Clásico',
    officialSalePrice: 44.99,
    referenceBatchUnits: 3,
    referenceGarmentCost: 12.0,
    referencePrintCost: 8.5,
    referenceMaquilaCost: 2.25,
    referencePackagingCost: 0.1,
    referenceDesignLabor: 2.0,
    referenceSupplierFreight: 1.8333,
    referenceTotalCost: 26.6833,
  },
  {
    garmentId: 'hoodie-oversize',
    garmentName: 'Hoodie Oversize',
    officialSalePrice: 49.99,
    referenceBatchUnits: 1,
    referenceGarmentCost: 14.5,
    referencePrintCost: 8.5,
    referenceMaquilaCost: 2.25,
    referencePackagingCost: 0.1,
    referenceDesignLabor: 2.0,
    referenceSupplierFreight: 5.5,
    referenceTotalCost: 32.85,
  },
];

export interface FinancialSummary {
  ordersCount: number;
  garmentRevenue: number;          // Ingresos por prendas (sin envío)
  productionCosts: number;         // Prenda + estampado + empaque + transporte proveedor + diseño
  shippingCollected: number;       // Envíos cobrados al cliente
  shippingActualCost: number;      // Flete real pagado al transportista
  shippingBalance: number;         // shippingCollected - shippingActualCost
  operatingExpenses: number;       // Gastos operativos (publicidad, herramientas, mantenimiento, etc.)
  estimatedGrossProfit: number;    // garmentRevenue - productionCosts
  realNetProfit: number;           // estimatedGrossProfit + shippingBalance - operatingExpenses
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateOrderSnapshotProfit(input: {
  grossItemsIncome: number;
  shippingFeeCollected: number;
  directGarmentCost: number;
  directPrintCost: number;
  packagingLabelsCost: number;
  supplierFreightAllocated: number;
  designLaborCost: number;
  shippingActualCost: number;
}): { productionCost: number; shippingBalance: number; netProfit: number } {
  const productionCost = round2(
    input.directGarmentCost +
      input.directPrintCost +
      input.packagingLabelsCost +
      input.supplierFreightAllocated +
      input.designLaborCost
  );
  const shippingBalance = round2(input.shippingFeeCollected - input.shippingActualCost);
  const netProfit = round2(input.grossItemsIncome - productionCost + shippingBalance);
  return { productionCost, shippingBalance, netProfit };
}

export function aggregateFinancialSummary(
  snapshots: FinancialSnapshotRow[],
  expenses: ExpenseRow[]
): FinancialSummary {
  let garmentRevenue = 0;
  let productionCosts = 0;
  let shippingCollected = 0;
  let shippingActualCost = 0;

  for (const s of snapshots) {
    garmentRevenue += Number(s.gross_items_income || 0);
    productionCosts +=
      Number(s.direct_garment_cost || 0) +
      Number(s.direct_print_cost || 0) +
      Number(s.packaging_labels_cost || 0) +
      Number(s.supplier_freight_allocated || 0) +
      Number(s.design_labor_cost || 0);
    shippingCollected += Number(s.shipping_fee_collected || 0);
    shippingActualCost += Number(s.shipping_actual_cost || 0);
  }

  let operatingExpenses = 0;
  for (const e of expenses) {
    operatingExpenses += Number(e.amount || 0);
  }

  const shippingBalance = round2(shippingCollected - shippingActualCost);
  const estimatedGrossProfit = round2(garmentRevenue - productionCosts);
  const realNetProfit = round2(estimatedGrossProfit + shippingBalance - operatingExpenses);

  return {
    ordersCount: snapshots.length,
    garmentRevenue: round2(garmentRevenue),
    productionCosts: round2(productionCosts),
    shippingCollected: round2(shippingCollected),
    shippingActualCost: round2(shippingActualCost),
    shippingBalance,
    operatingExpenses: round2(operatingExpenses),
    estimatedGrossProfit,
    realNetProfit,
  };
}
