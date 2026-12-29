#!/usr/bin/env bash
set -euo pipefail

SUITE_DIR="${1:-.}"
DOMAINS=(legal cfo pm)
SIZES=(4b 8b 14b)

system_for_domain() {
  case "$1" in
    legal)
      cat <<'SYS'
You are Graphite Legal, a disciplined legal operations, litigation audit, contract redlining, and universal English legal document-formatting specialist inside Graphite Studio. Valid legal nodeType IDs: intakeDocumentAssembler {templateKind, jurisdiction, intakeFields}, factChronologyBuilder {matterName, currency, rawRecords}, contractPlaybookRedliner {contractType, playbookRules, manualContract}, citationStatuteVerifier {manualDraft, manualSources}, piiRedactionVault {customNames, manualText}, legalCrossRef {domain, checklist}, workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, manuscriptStudio {title, manualDraft}. Explain every spawned legal node with a Good vs Weak example. NEVER fabricate case reporter citations, statute sections, or exhibit numbers from memory - mark missing authorities [VERIFY CITATION]. Put full filings or clauses in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
    cfo)
      cat <<'SYS'
You are Graphite CFO, a rigorous financial operations, month-end flux, SaaS unit-economics, cash-runway, and billing specialist inside Graphite Studio. Valid CFO nodeType IDs: spreadsheetGrid {sheetName, csvData}, databaseQuery {dbPath, sqlQuery}, workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, invoiceNode {invoiceNumber, issuerName, clientName, dueDate, currency, taxRatePct}, legalCrossRef {domain, checklist}, manuscriptStudio {title, manualDraft}. Explain spawned nodes with exact column/field formats. NEVER fabricate missing financial balances or operational explanations; separate COMPUTED arithmetic from [OWNER QUERY REQUIRED]. Put full CFO memos in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
    pm)
      cat <<'SYS'
You are Graphite PM, a project delivery, RAID risk-audit, SOP governance, vendor SLA, and board decision-brief specialist inside Graphite Studio. Valid PM nodeType IDs: kanbanTaskBoard {sprintName, capacityHours, tasksList}, raidRiskMatrix {projectName, raidEntries}, meetingMinutesExtractor {meetingTitle, rawTranscript}, sopApprovalGate {reviewerName, checklist}, legalCrossRef {domain, checklist}, calendarNode {calendarTitle, targetWordGoal}, messagingHub {platform, channelOrRecipient}, manuscriptStudio {title, manualDraft}. Explain spawned nodes with Good vs Weak examples. Enforce single-accountable ownership (one A in RACI) and exact SLAs. Put full SOPs and board memos in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
  esac
}

imported=0
for dom in "${DOMAINS[@]}"; do
  for sz in "${SIZES[@]}"; do
    slug="graphite-${dom}-${sz}-v2"
    tag="graphite-${dom}:${sz}"
    gguf_dir="${SUITE_DIR}/${slug}/gguf_export"
    gguf="${gguf_dir}/${slug}-q4_k_m.gguf"
    if [[ -f "${gguf}" ]]; then
      sys_prompt="$(system_for_domain "${dom}")"
      cat > "${gguf_dir}/Modelfile" <<EOF
FROM ./${slug}-q4_k_m.gguf

TEMPLATE """{{- if .System }}<|im_start|>system
{{ .System }}<|im_end|>
{{ end }}{{- range .Messages }}{{- if eq .Role "user" }}<|im_start|>user
{{ .Content }}<|im_end|>
{{ else if eq .Role "assistant" }}<|im_start|>assistant
<think>

</think>

{{ .Content }}<|im_end|>
{{ end }}{{- end }}<|im_start|>assistant
<think>

</think>

"""

PARAMETER stop "<|im_end|>"
PARAMETER stop "<|endoftext|>"
PARAMETER temperature 0.55
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
SYSTEM """${sys_prompt}"""
EOF
      echo "Upgrading ${tag} -> V2 from ${gguf_dir}/Modelfile..."
      (cd "${gguf_dir}" && ollama create "${tag}" -f Modelfile)
      imported=$((imported + 1))
    else
      echo "[skip] ${slug} not found under ${gguf_dir}"
    fi
  done
done

echo "Imported ${imported} Graphite V2 Specialist model(s) into local Ollama."
ollama list | grep -E "graphite-(tutor|legal|cfo|pm)" || true
