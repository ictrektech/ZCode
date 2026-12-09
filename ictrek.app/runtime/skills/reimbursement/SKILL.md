---
name: reimbursement
description: Fill the company expense reimbursement workbook from invoices, receipts, and supporting documents on VOS. 用户提到费用报销、報銷、报销单、发票或行程单时使用。
---

# Expense reimbursement · 费用报销

Run all commands from the active ZCode project's root. Reports, original documents,
and workbooks stay under that project's `reimbursements/`.

```sh
python3 /usr/local/lib/zcode/vos-skills/reimbursement/scripts/reimbursement.py <command>
```

1. Run `status` first. Reuse a matching open report, or run
   `init --applicant "<name>"` and retain the returned ID. Pass `--app <id>`
   to subsequent commands. Department and category default to the user's
   settings, then to the most recent report. Leave missing values pending.
2. Record each file. Use `add <path> --kind attachment` for itineraries and
   other supporting documents that do not require an invoice row. For invoices:
   - In `cloud` mode, run `text <path>` for PDFs. If the fields are unavailable
     in the text, try `extract <path>` for railway XML, then render unreadable
     PDF pages with `pdftoppm` to a temporary directory and read the images
     using ZCode's Read tool. Use Read directly for image uploads. If the
     model cannot read the image, ask the user for the missing fields.
     Pass verified fields via `add <path> --fields '<JSON object>'` or
     `--fields-file <json-file>`.
   - In `local` mode, use `add <path>`. The CLI reads railway XML or invokes
     V-Lens, depending on the file. Explicitly provided fields work in either
     mode. Only change modes or models when the user asks.
   - The fields are `invoice_number`, `issue_date`, `total_with_tax`,
     `invoice_type`, `seller_name`, `item_name`, `amount`, `tax_amount`,
     and boolean `is_red`. The first three are required. Use only values
     verified against the source. Use 普通发票 for a railway e-ticket.
   - A repeated file in the same report is acknowledged without adding a row.
     If another report has the file, use that report or archive it only after
     the user confirms that the earlier report should be voided.
3. When the user has finished sending documents, summarize the extracted
   fields and confirm unresolved department, category, expense subjects,
   attachment page count and advances together. Use `subjects` for the
   allowed expense subjects. Save corrections using
   `update --app <id> --header department=<value>` or
   `update --app <id> --row <number> --field subject=<value>`. Run
   `fill --app <id>` and report validation errors using the CLI response.
4. Share the exact XLSX path returned by `fill` as a clickable workspace
   file link. The form leaves approvals and signatures blank. To change
   amounts, update the report and regenerate the workbook so the uppercase
   amount stays in sync. If the user asks for online editing, use the
   `vos-office` skill to upload a copy under a distinct name, then direct the
   user to that file under V-Office → My Documents. If V-Office is unavailable,
   the downloadable file remains in the project.
