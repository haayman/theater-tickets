<template>
  <section class="payments tt-panel">
    <h2 class="tt-section-title">Betalingen</h2>

    <div v-for="payment in sortedPayments" :key="payment.id" class="payments__row">
      <span class="payments__description">{{ payment.description }}</span>
      <span class="payments__date">{{ payment.paidAt ? formatDate(payment.paidAt, "d MMM yyyy HH:mm") : "" }}</span>
      <span>
        <v-chip size="small" variant="tonal" :color="paymentStatusColor(payment.status)" label>
          {{ paymentStatusLabel(payment.status) }}
        </v-chip>
      </span>
      <span class="payments__amount">
        {{ formatMoney(payment.amount) }}
        <span v-if="payment.amountRefunded" class="payments__refunded">
          {{ formatMoney(payment.amountRefunded) }} teruggestort
        </span>
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Payment } from "~/models";

const { payments } = defineProps<{
  payments: Payment[];
}>();

/** nieuwste eerst */
const sortedPayments = computed(() => [...payments].sort((first, second) => second.id - first.id));
</script>

<style lang="scss">
.payments {
  padding: 20px 24px 12px;
  margin-bottom: 16px;
}

/* omschrijving | betaald op | status | bedrag */
.payments__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px 130px 130px;
  align-items: center;
  gap: 4px 16px;
  padding: 8px 0;
  border-top: 1px solid var(--tt-border);
}

.payments__description {
  overflow-wrap: anywhere;
}

.payments__date {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.payments__amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.payments__refunded {
  display: block;
  font-size: 0.85rem;
  opacity: 0.7;
}

@media (max-width: 700px) {
  .payments__row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .payments__amount {
    grid-column: 2;
    grid-row: 1;
  }
}
</style>
