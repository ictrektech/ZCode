---
name: reimbursement
description: Organize expense receipts into the bundled reimbursement spreadsheet, with V-Lens OCR and V-Office editing available on VOS.
---

Use the reimbursement script against the current zcode workspace. It stores each expense report and source documents under the workspace's `reimbursements/` folder. It uses the current VOS account for app access.

```sh
python3 /usr/local/lib/zcode/vos-skills/reimbursement/scripts/reimbursement.py init --applicant "<name>"
python3 /usr/local/lib/zcode/vos-skills/reimbursement/scripts/reimbursement.py add invoice.pdf --fields-file invoice.json
python3 /usr/local/lib/zcode/vos-skills/reimbursement/scripts/reimbursement.py fill
```

The default recognition mode is `cloud`. Read the document with the current conversation model and provide the extracted fields as JSON: `invoice_number`, `issue_date`, `total_with_tax`, `invoice_type`, `seller_name`, `item_name`, `amount`, `tax_amount`, and `is_red` when available. If the user chooses V-Lens local OCR, call `config --recognition local [--model <id>]` and add the invoice without a fields file. V-Lens must be installed and accessible to this VOS user. Do not switch recognition modes without the user's direction.

Use `add --kind attachment` to retain supporting files without adding an expense row. Use `list` and `show` to review stored reports. Confirm missing or uncertain values with the user and update them with `update --row N --field key=value` or `update --header key=value`. Run `fill` again after corrections. Share the resulting XLSX inside zcode, or use the bundled `vos-office` skill if the user asks to open it for online editing.
