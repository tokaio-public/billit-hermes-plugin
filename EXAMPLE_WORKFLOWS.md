# Example Workflows - Billit Hermes AI Plugin

## Overview

This guide provides real-world examples of how to use the Billit Hermes AI plugin for common business operations.

---

## Workflow 1: Complete Invoice Lifecycle

### Overview
Create a party, create an invoice, send it, receive payment confirmation, and close the invoice.

### Use Case
A freelancer needs to invoice a client, send the invoice, track payment, and close it.

### Step-by-Step

#### 1. Create Party (Customer)

```typescript
import { toolRegistry } from './src/registry/tool-registry';

// Create customer party
const partyResult = await toolRegistry.executeTool(
  'parties_create',
  {
    name: 'ACME Corporation',
    email: 'billing@acme.com',
    phone: '+32123456789',
    city: 'Brussels',
    zipCode: '1000',
    country: 'BE',
    vatNumber: 'BE0123456789'
  },
  true  // requires confirmation
);

console.log('Party created:', partyResult.ID);
const partyId = partyResult.ID;
```

#### 2. Create Invoice

```typescript
// Create invoice for the party
const invoiceResult = await toolRegistry.executeTool(
  'invoices_create',
  {
    partyId: partyId,
    invoiceNumber: 'INV-2024-001',
    currency: 'EUR',
    dueDate: '2024-02-15',
    invoiceDate: '2024-01-15',
    lineItems: [
      {
        description: 'Consulting Services - January 2024',
        quantity: 10,
        unitPrice: '100.00',
        unitTaxRate: 21
      },
      {
        description: 'Support Services',
        quantity: 5,
        unitPrice: '50.00',
        unitTaxRate: 21
      }
    ]
  },
  true
);

console.log('Invoice created:', invoiceResult.ID);
const invoiceId = invoiceResult.ID;
```

#### 3. Send Invoice

```typescript
// Send invoice to customer
const sendResult = await toolRegistry.executeTool(
  'invoices_send',
  {
    invoiceId: invoiceId,
    recipientEmail: 'billing@acme.com',
    subject: 'Invoice INV-2024-001',
    message: 'Please find your invoice attached. Payment due by 2024-02-15.'
  },
  true
);

console.log('Invoice sent successfully');
```

#### 4. Get Invoice Details

```typescript
// Retrieve invoice to check status
const invoice = await toolRegistry.executeTool(
  'invoices_get',
  {
    invoiceId: invoiceId
  },
  false
);

console.log('Invoice Status:', invoice.status);
console.log('Total Amount:', invoice.totalAmount);
console.log('Amount Due:', invoice.amountDue);
```

#### 5. Record Payment

```typescript
// Record payment received from customer
const paymentResult = await toolRegistry.executeTool(
  'payments_record',
  {
    invoiceId: invoiceId,
    amount: '1650.00',  // Total: (10*100 + 5*50) + 21% VAT
    paymentDate: '2024-01-20',
    paymentMethod: 'BankTransfer'
  },
  true
);

console.log('Payment recorded');
```

#### 6. Archive Invoice

```typescript
// Mark invoice as paid/archived
const archiveResult = await toolRegistry.executeTool(
  'invoices_archive',
  {
    invoiceId: invoiceId
  },
  true
);

console.log('Invoice archived');
```

### Complete Workflow Code

```typescript
async function completeInvoiceWorkflow() {
  try {
    // 1. Create party
    const party = await toolRegistry.executeTool(
      'parties_create',
      {
        name: 'ACME Corporation',
        email: 'billing@acme.com',
        phone: '+32123456789',
        city: 'Brussels',
        zipCode: '1000',
        country: 'BE',
        vatNumber: 'BE0123456789'
      },
      true
    );
    
    // 2. Create invoice
    const invoice = await toolRegistry.executeTool(
      'invoices_create',
      {
        partyId: party.ID,
        invoiceNumber: 'INV-2024-001',
        currency: 'EUR',
        dueDate: '2024-02-15',
        invoiceDate: '2024-01-15',
        lineItems: [
          {
            description: 'Consulting Services',
            quantity: 10,
            unitPrice: '100.00',
            unitTaxRate: 21
          }
        ]
      },
      true
    );
    
    // 3. Send invoice
    await toolRegistry.executeTool(
      'invoices_send',
      { invoiceId: invoice.ID, recipientEmail: party.email },
      true
    );
    
    // 4. Record payment
    await toolRegistry.executeTool(
      'payments_record',
      {
        invoiceId: invoice.ID,
        amount: '1210.00',
        paymentDate: new Date().toISOString(),
        paymentMethod: 'BankTransfer'
      },
      true
    );
    
    // 5. Archive
    await toolRegistry.executeTool(
      'invoices_archive',
      { invoiceId: invoice.ID },
      true
    );
    
    console.log('✓ Invoice workflow complete');
  } catch (error) {
    console.error('Workflow failed:', error.message);
  }
}

completeInvoiceWorkflow();
```

---

## Workflow 2: Batch Invoice Processing

### Overview
Process multiple invoices from a CSV file, tracking successes and failures.

### Use Case
A business needs to create 100+ invoices from customer data in a spreadsheet.

### Implementation

```typescript
import fs from 'fs';
import csv from 'csv-parser';

async function batchInvoiceProcessing() {
  const results = {
    successful: 0,
    failed: 0,
    errors: []
  };
  
  // Read CSV file
  fs.createReadStream('invoices.csv')
    .pipe(csv())
    .on('data', async (row) => {
      try {
        // 1. Create or get party
        let party;
        const existingParties = await toolRegistry.executeTool(
          'parties_list',
          { search: row.company_name },
          false
        );
        
        if (existingParties.length > 0) {
          party = existingParties[0];
        } else {
          party = await toolRegistry.executeTool(
            'parties_create',
            {
              name: row.company_name,
              email: row.email,
              city: row.city,
              country: row.country
            },
            true
          );
        }
        
        // 2. Create invoice
        const invoice = await toolRegistry.executeTool(
          'invoices_create',
          {
            partyId: party.ID,
            invoiceNumber: row.invoice_number,
            currency: 'EUR',
            dueDate: row.due_date,
            lineItems: [
              {
                description: row.description,
                quantity: parseFloat(row.quantity),
                unitPrice: row.unit_price,
                unitTaxRate: 21
              }
            ]
          },
          true
        );
        
        // 3. Send invoice
        await toolRegistry.executeTool(
          'invoices_send',
          {
            invoiceId: invoice.ID,
            recipientEmail: party.email
          },
          true
        );
        
        results.successful++;
        console.log(`✓ ${row.invoice_number} created and sent`);
        
      } catch (error) {
        results.failed++;
        results.errors.push({
          invoiceNumber: row.invoice_number,
          error: error.message
        });
        console.error(`✗ ${row.invoice_number} failed:`, error.message);
      }
    })
    .on('end', () => {
      console.log('\n=== Batch Processing Summary ===');
      console.log(`Successful: ${results.successful}`);
      console.log(`Failed: ${results.failed}`);
      
      if (results.errors.length > 0) {
        console.log('\nErrors:');
        results.errors.forEach(err => {
          console.log(`  - ${err.invoiceNumber}: ${err.error}`);
        });
      }
    });
}

batchInvoiceProcessing();
```

### CSV Format (invoices.csv)

```csv
invoice_number,company_name,email,city,country,description,quantity,unit_price,due_date
INV-001,Company A,contact@a.com,Brussels,BE,Services,1,1000.00,2024-02-15
INV-002,Company B,contact@b.com,Antwerp,BE,Products,5,200.00,2024-02-20
INV-003,Company C,contact@c.com,Ghent,BE,Consulting,10,150.00,2024-02-28
```

---

## Workflow 3: Payment Reconciliation

### Overview
Download bank transactions and reconcile them with invoices.

### Use Case
An accountant needs to match bank payments with invoices to update accounting records.

### Implementation

```typescript
async function paymentReconciliation() {
  try {
    // 1. Get all invoices with pending payments
    const unpaidInvoices = await toolRegistry.executeTool(
      'invoices_list',
      {
        filter: { status: 'sent', amountDue: { $gt: 0 } },
        limit: 100
      },
      false
    );
    
    console.log(`Found ${unpaidInvoices.length} unpaid invoices`);
    
    // 2. Get bank transactions
    const transactions = await toolRegistry.executeTool(
      'bank_transactions_list',
      {
        startDate: '2024-01-01',
        endDate: '2024-01-31',
        type: 'credit'
      },
      false
    );
    
    console.log(`Found ${transactions.length} bank transactions`);
    
    // 3. Reconcile payments
    const reconciled = [];
    const unmatched = [];
    
    for (const transaction of transactions) {
      // Find matching invoice
      const matchingInvoice = unpaidInvoices.find(inv =>
        inv.totalAmount === transaction.amount &&
        inv.party.bankAccount === transaction.senderAccount
      );
      
      if (matchingInvoice) {
        // Record payment
        await toolRegistry.executeTool(
          'payments_record',
          {
            invoiceId: matchingInvoice.ID,
            amount: transaction.amount,
            paymentDate: transaction.date,
            paymentMethod: 'BankTransfer',
            reference: transaction.reference
          },
          true
        );
        
        reconciled.push({
          invoiceNumber: matchingInvoice.invoiceNumber,
          amount: transaction.amount,
          date: transaction.date
        });
        
        console.log(`✓ Reconciled: ${matchingInvoice.invoiceNumber} - €${transaction.amount}`);
      } else {
        unmatched.push(transaction);
      }
    }
    
    // 4. Report summary
    console.log('\n=== Reconciliation Summary ===');
    console.log(`Reconciled: ${reconciled.length}`);
    console.log(`Unmatched: ${unmatched.length}`);
    
    if (unmatched.length > 0) {
      console.log('\nUnmatched Transactions:');
      unmatched.forEach(trans => {
        console.log(`  - €${trans.amount} from ${trans.senderName}`);
      });
    }
    
  } catch (error) {
    console.error('Reconciliation failed:', error.message);
  }
}

paymentReconciliation();
```

---

## Workflow 4: Credit Note Processing

### Overview
Handle returns by creating credit notes and adjusting accounts.

### Use Case
A customer returns products, and the business needs to issue a credit note.

### Implementation

```typescript
async function creditNoteWorkflow(invoiceId, returnedAmount, reason) {
  try {
    // 1. Get original invoice
    const originalInvoice = await toolRegistry.executeTool(
      'invoices_get',
      { invoiceId },
      false
    );
    
    console.log(`Processing credit note for invoice: ${originalInvoice.invoiceNumber}`);
    
    // 2. Create credit note
    const creditNote = await toolRegistry.executeTool(
      'credit_notes_create',
      {
        invoiceId: invoiceId,
        creditNoteNumber: `CN-${Date.now()}`,
        currency: 'EUR',
        reason: reason,
        lineItems: [
          {
            description: `Credit for returned items - ${reason}`,
            quantity: 1,
            unitPrice: returnedAmount.toString(),
            unitTaxRate: 21
          }
        ]
      },
      true
    );
    
    console.log(`Credit note created: ${creditNote.ID}`);
    
    // 3. Send credit note to customer
    await toolRegistry.executeTool(
      'credit_notes_send',
      {
        creditNoteId: creditNote.ID,
        recipientEmail: originalInvoice.party.email,
        subject: `Credit Note for Invoice ${originalInvoice.invoiceNumber}`
      },
      true
    );
    
    // 4. Apply credit to account
    const updatedInvoice = await toolRegistry.executeTool(
      'invoices_get',
      { invoiceId },
      false
    );
    
    const newAmountDue = updatedInvoice.amountDue - returnedAmount;
    
    console.log(`\n✓ Credit note processed`);
    console.log(`Original invoice: €${updatedInvoice.totalAmount}`);
    console.log(`Credit applied: €${returnedAmount}`);
    console.log(`New amount due: €${newAmountDue}`);
    
  } catch (error) {
    console.error('Credit note workflow failed:', error.message);
  }
}

// Example usage
creditNoteWorkflow(
  'inv-123',
  500.00,
  'Product defect - customer return'
);
```

---

## Workflow 5: Webhook Event Processing

### Overview
Listen for Billit events and trigger automated actions.

### Use Case
When an invoice is paid, automatically send a thank you email and update CRM.

### Implementation

```typescript
import express from 'express';
import { verifyWebhookSignature } from './src/utils/webhook-utils';

const app = express();
app.use(express.json());

// Webhook endpoint
app.post('/webhooks/billit', async (req, res) => {
  try {
    // 1. Verify webhook signature
    const signature = req.headers['x-billit-signature'];
    const body = JSON.stringify(req.body);
    
    if (!verifyWebhookSignature(body, signature, process.env.WEBHOOK_SECRET)) {
      return res.status(401).json({ error: 'Invalid signature' });
    }
    
    const event = req.body;
    console.log(`Received webhook event: ${event.type}`);
    
    // 2. Process different event types
    switch (event.type) {
      case 'invoice.paid':
        await handleInvoicePaid(event.data);
        break;
        
      case 'invoice.sent':
        await handleInvoiceSent(event.data);
        break;
        
      case 'invoice.overdue':
        await handleInvoiceOverdue(event.data);
        break;
        
      case 'payment.received':
        await handlePaymentReceived(event.data);
        break;
    }
    
    res.json({ success: true });
    
  } catch (error) {
    console.error('Webhook processing failed:', error);
    res.status(500).json({ error: error.message });
  }
});

// Event handlers
async function handleInvoicePaid(data) {
  console.log(`Invoice ${data.invoiceNumber} was paid`);
  
  // 1. Update invoice status
  await toolRegistry.executeTool(
    'invoices_archive',
    { invoiceId: data.invoiceId },
    true
  );
  
  // 2. Send thank you email (custom logic)
  await sendThankYouEmail(data.partyEmail);
  
  // 3. Update CRM (custom logic)
  await updateCRM(data.partyId, { lastPaidDate: new Date() });
}

async function handleInvoiceSent(data) {
  console.log(`Invoice ${data.invoiceNumber} was sent`);
  
  // Log send event
  await logActivity('invoice_sent', {
    invoiceId: data.invoiceId,
    timestamp: new Date()
  });
}

async function handleInvoiceOverdue(data) {
  console.log(`Invoice ${data.invoiceNumber} is overdue`);
  
  // Send reminder email
  const invoice = await toolRegistry.executeTool(
    'invoices_get',
    { invoiceId: data.invoiceId },
    false
  );
  
  await sendReminderEmail(
    invoice.party.email,
    invoice,
    'OVERDUE'
  );
}

async function handlePaymentReceived(data) {
  console.log(`Payment received: €${data.amount}`);
  
  // Update accounting records
  await updateAccountingRecords({
    type: 'payment_received',
    amount: data.amount,
    date: data.paymentDate,
    reference: data.reference
  });
}

app.listen(3000, () => {
  console.log('Webhook server listening on port 3000');
});
```

---

## Workflow 6: Reports & Analytics

### Overview
Generate financial reports for business analysis.

### Use Case
Get monthly revenue, expenses, and profitability summary.

### Implementation

```typescript
async function generateMonthlyReport(month, year) {
  try {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];
    
    // 1. Get invoices for the month
    const invoices = await toolRegistry.executeTool(
      'invoices_list',
      {
        filter: {
          invoiceDate: {
            $gte: startDate,
            $lte: endDate
          }
        }
      },
      false
    );
    
    // 2. Get purchase invoices (expenses)
    const purchases = await toolRegistry.executeTool(
      'purchase_invoices_list',
      {
        filter: {
          purchaseDate: {
            $gte: startDate,
            $lte: endDate
          }
        }
      },
      false
    );
    
    // 3. Calculate metrics
    const revenue = invoices.reduce((sum, inv) => 
      sum + parseFloat(inv.totalAmount), 0
    );
    
    const expenses = purchases.reduce((sum, inv) =>
      sum + parseFloat(inv.totalAmount), 0
    );
    
    const profit = revenue - expenses;
    const margin = (profit / revenue * 100).toFixed(2);
    
    // 4. Get accounting export
    const accountingData = await toolRegistry.executeTool(
      'accounting_export',
      {
        startDate: startDate,
        endDate: endDate,
        format: 'json'
      },
      false
    );
    
    // 5. Generate report
    const report = {
      period: `${year}-${String(month).padStart(2, '0')}`,
      revenue: revenue,
      expenses: expenses,
      profit: profit,
      margin: margin,
      invoiceCount: invoices.length,
      purchaseCount: purchases.length,
      accounting: accountingData,
      generatedAt: new Date().toISOString()
    };
    
    // 6. Export as PDF or JSON
    console.log('\n=== Monthly Financial Report ===');
    console.log(`Period: ${report.period}`);
    console.log(`Revenue: €${report.revenue.toFixed(2)}`);
    console.log(`Expenses: €${report.expenses.toFixed(2)}`);
    console.log(`Profit: €${report.profit.toFixed(2)}`);
    console.log(`Margin: ${report.margin}%`);
    
    return report;
    
  } catch (error) {
    console.error('Report generation failed:', error.message);
  }
}

// Generate January 2024 report
const report = await generateMonthlyReport(1, 2024);
```

---

## Common Patterns

### Error Handling

```typescript
import { BillitError, ValidationError } from './src/types/errors';

try {
  const result = await toolRegistry.executeTool(toolName, data, confirmation);
} catch (error) {
  if (error instanceof ValidationError) {
    console.error('Invalid data:', error.message);
    // Fix input and retry
  } else if (error instanceof BillitError) {
    if (error.isRetryable) {
      // Retry with exponential backoff
      setTimeout(() => retryOperation(), 1000);
    } else {
      console.error('Permanent error:', error.message);
      // Handle permanent error
    }
  }
}
```

### Pagination

```typescript
let allResults = [];
let page = 0;
const pageSize = 50;

while (true) {
  const result = await toolRegistry.executeTool(
    'invoices_list',
    {
      skip: page * pageSize,
      top: pageSize
    },
    false
  );
  
  if (result.length === 0) break;
  
  allResults = allResults.concat(result);
  page++;
}

console.log(`Total results: ${allResults.length}`);
```

### Retry Logic

```typescript
async function withRetry(fn, maxAttempts = 3, delay = 1000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      console.log(`Attempt ${attempt} failed, retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2;  // Exponential backoff
    }
  }
}

// Usage
const result = await withRetry(
  () => toolRegistry.executeTool('invoices_create', data, true)
);
```

---

## Next Steps

1. Choose a workflow that matches your needs
2. Copy the code example
3. Update with your data
4. Run and monitor
5. Customize for your business process

For more information:
- [Configuration Guide](CONFIGURATION_GUIDE.md)
- [API Coverage](API_COVERAGE_DESIGN.md)
- [Quick Reference](QUICK_REFERENCE.md)

