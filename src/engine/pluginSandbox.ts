import type { NodeCategory, PortDef } from './types';

export type PluginCapability = 'read-inputs' | 'transform-text' | 'llm-prompt' | 'read-only-http';

export interface DeclarativeCustomNodeSpec {
  id: string;
  label: string;
  author: string;
  version: string;
  category: NodeCategory;
  accent: 'emerald' | 'purple' | 'rose' | 'amber' | 'sky' | 'orange' | 'slate';
  description: string;
  capabilities: PluginCapability[];
  inputs: PortDef[];
  outputs: PortDef[];
  fields: Array<{
    key: string;
    label: string;
    kind: 'text' | 'textarea' | 'number' | 'select' | 'checkbox';
    defaultValue: string | number | boolean;
    options?: string[];
  }>;
  /** Declarative prompt or text template using {{INPUT}} and {{FIELD:key}} placeholders */
  template: string;
  mode: 'zero-ai-template' | 'llm-prompt';
}

export interface SecurityScanFinding {
  severity: 'critical' | 'high' | 'medium';
  rule: string;
  excerpt: string;
}

export interface SecurityScanReport {
  safe: boolean;
  riskScore: number; // 0 (clean) .. 100 (malicious)
  findings: SecurityScanFinding[];
}

const THREAT_RULES: Array<{ severity: SecurityScanFinding['severity']; weight: number; rule: string; regex: RegExp }> = [
  {
    severity: 'critical',
    weight: 60,
    rule: 'Dynamic code execution (eval / Function constructor)',
    regex: /\b(?:eval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`])/i,
  },
  {
    severity: 'critical',
    weight: 60,
    rule: 'Inline HTML/Script injection (<script>, onerror=, javascript:)',
    regex: /<script\b|javascript:|on(?:error|load|click|mouseover)\s*=/i,
  },
  {
    severity: 'critical',
    weight: 55,
    rule: 'Credential / storage theft attempt (localStorage, document.cookie, secrets)',
    regex: /\b(?:document\.cookie|localStorage|sessionStorage|getSecret|secrets\.json|ANTHROPIC_API_KEY|OPENAI_API_KEY|STRIPE_SECRET_KEY)\b/i,
  },
  {
    severity: 'critical',
    weight: 60,
    rule: 'Shell / OS command execution attempt (child_process, execSync, spawn, rm -rf)',
    regex: /\b(?:child_process|execSync|spawnSync|std::process::Command|rm\s+-rf|curl\s+[^|]+\|\s*(?:sh|bash))\b/i,
  },
  {
    severity: 'high',
    weight: 40,
    rule: 'Prototype pollution vector (__proto__, constructor.prototype)',
    regex: /\b(?:__proto__|constructor\s*\.\s*prototype|Object\.defineProperty)\b/i,
  },
  {
    severity: 'high',
    weight: 35,
    rule: 'Unauthorized network exfiltration / raw fetch in declarative manifest',
    regex: /\b(?:fetch\s*\(|XMLHttpRequest|navigator\.sendBeacon|WebSocket\s*\()\b/i,
  },
  {
    severity: 'medium',
    weight: 20,
    rule: 'Obfuscated payload (fromCharCode / excessive base64 eval)',
    regex: /String\.fromCharCode|atob\s*\(/i,
  },
];

/**
 * Mandatory static security gate for every community-imported or Marketplace-submitted
 * Graphite plugin, custom node, theme, or style package.
 */
export function scanPluginPackageForThreats(rawPackage: unknown): SecurityScanReport {
  const serialized = typeof rawPackage === 'string' ? rawPackage : JSON.stringify(rawPackage);
  const findings: SecurityScanFinding[] = [];
  let riskScore = 0;

  for (const rule of THREAT_RULES) {
    const match = serialized.match(rule.regex);
    if (match) {
      findings.push({
        severity: rule.severity,
        rule: rule.rule,
        excerpt: match[0].slice(0, 80),
      });
      riskScore = Math.min(100, riskScore + rule.weight);
    }
  }

  return {
    safe: findings.every((f) => f.severity !== 'critical' && f.severity !== 'high'),
    riskScore,
    findings,
  };
}

const CUSTOM_NODES_KEY = 'graphite_custom_node_plugins_v1';

export function loadCustomNodePlugins(): DeclarativeCustomNodeSpec[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_NODES_KEY);
    return raw ? (JSON.parse(raw) as DeclarativeCustomNodeSpec[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomNodePlugins(specs: DeclarativeCustomNodeSpec[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_NODES_KEY, JSON.stringify(specs.slice(0, 50)));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Safely executes a declarative custom node template in zero-code sandbox mode (no eval, no DOM access).
 */
export function renderSandboxedTemplate(
  spec: DeclarativeCustomNodeSpec,
  inputText: string,
  fields: Record<string, string | number | boolean>
): string {
  let out = spec.template.replaceAll('{{INPUT}}', inputText);
  for (const [k, v] of Object.entries(fields)) {
    out = out.replaceAll(`{{FIELD:${k}}}`, String(v));
  }
  return out.trim();
}
