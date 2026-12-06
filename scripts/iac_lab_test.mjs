// Infrastructure as Code lab test: drives each Terraform lab through its key scenarios via
// the real DOM controls and asserts the simulated Terraform output is right.
// Usage: node scripts/iac_lab_test.mjs   (needs Chrome or Edge; see scripts/lab_cdp.mjs)
import { start, quit } from "./lab_cdp.mjs";
const s = await start();
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? "\n     " + String(detail).slice(0, 600).replace(/\n/g, "\n     ") : ""}`);
const txt = (id) => s.ev(`document.getElementById(${JSON.stringify(id)}).textContent`);
const click = (id) => s.ev(`document.getElementById(${JSON.stringify(id)}).click()`);
const sel = (q) => s.ev(`document.querySelector(${JSON.stringify(q)}).click()`);
const setv = (id, v, ev = "input") => s.ev(`(() => { const e = document.getElementById(${JSON.stringify(id)});
  if (e.type === 'checkbox') e.checked = ${JSON.stringify(v)}; else e.value = ${JSON.stringify(v)};
  e.dispatchEvent(new Event(${JSON.stringify(ev)}, { bubbles: true })); })()`);
const disabled = (id) => s.ev(`document.getElementById(${JSON.stringify(id)}).disabled`);
const has = (t, ...subs) => subs.every((x) => t.includes(x));

/* ---------------- Terraform Basics ---------------- */
await s.goto(s.BASE + "iac/terraform-basics.html");
let p = await txt("plan-out");
check("basics: empty account plans 3 creates", has(p, "aws_instance.web will be created", "aws_s3_bucket.reports will be created",
  "aws_s3_bucket_versioning.reports will be created", "Plan: 3 to add, 0 to change, 0 to destroy.") && !p.includes("-/+"), p);
check("basics: versioning bucket is (known after apply) when bucket is new", /aws_s3_bucket_versioning[\s\S]*\+ bucket\s+= \(known after apply\)/.test(p), p);
await click("b-apply");
let a = await txt("apply-out");
check("basics: apply creates bucket before versioning", a.indexOf("aws_s3_bucket.reports: Creating...") < a.indexOf("aws_s3_bucket_versioning.reports: Creating...") && a.includes("Apply complete! Resources: 3 added, 0 changed, 0 destroyed."), a);
p = await txt("plan-out");
check("basics: plan after apply says No changes", p.includes("No changes. Your infrastructure matches the configuration.") && p.includes("aws_s3_bucket.reports: Refreshing state... [id=example-reports-dev]"), p);
check("basics: account shows the bucket and instance", has(await txt("r-bucket"), "example-reports-dev", "Enabled") && /i-0[0-9a-f]{16}/.test(await txt("r-inst")));

await setv("f-env", "prod", "change");
p = await txt("plan-out");
check("basics: tag change is ~ update in-place", has(p, "aws_s3_bucket.reports will be updated in-place", '~ "Environment" = "dev" -> "prod"', "Plan: 0 to add, 1 to change, 0 to destroy.") && !p.includes("must be replaced"), p);
await setv("f-type", "t3.small", "change");
p = await txt("plan-out");
check("basics: instance_type change is in-place", has(p, "aws_instance.web will be updated in-place", '~ instance_type = "t3.micro" -> "t3.small"', "Plan: 0 to add, 2 to change, 0 to destroy."), p);
await setv("f-ami", "ami-0fedcba9876543210", "change");
p = await txt("plan-out");
check("basics: AMI change forces replacement (-/+)", has(p, "aws_instance.web must be replaced", "-/+ resource \"aws_instance\" \"web\"",
  '"ami-0123456789abcdef0" -> "ami-0fedcba9876543210" # forces replacement', "-/+ destroy and then create replacement", "Plan: 1 to add, 1 to change, 1 to destroy."), p);
check("basics: summary status mirrors the plan", (await txt("plan-sum")) === "Plan: 1 to add, 1 to change, 1 to destroy.");
await click("b-apply");
a = await txt("apply-out");
check("basics: replace apply destroys then creates the instance", a.indexOf("aws_instance.web: Destroying...") < a.indexOf("aws_instance.web: Creating...") && a.includes("Apply complete! Resources: 1 added, 1 changed, 1 destroyed."), a);

await setv("f-ver", false, "change");
p = await txt("plan-out");
check("basics: removing versioning block is - destroy", has(p, "aws_s3_bucket_versioning.reports will be destroyed", "(because aws_s3_bucket_versioning.reports is not in configuration)", "Plan: 0 to add, 0 to change, 1 to destroy."), p);
await setv("f-ver", true, "change");

await setv("f-bucket", "example-reports-dev-2");
p = await txt("plan-out");
check("basics: bucket rename replaces bucket and its versioning (dependency)", has(p, "aws_s3_bucket.reports must be replaced", '"example-reports-dev" -> "example-reports-dev-2" # forces replacement',
  "aws_s3_bucket_versioning.reports must be replaced", '~ bucket = "example-reports-dev" -> (known after apply) # forces replacement', "Plan: 2 to add, 0 to change, 2 to destroy."), p);
await click("b-upload");
check("basics: app upload puts 3 objects in bucket", (await txt("r-bucket")).includes("3"));
await click("b-apply");
a = await txt("apply-out");
check("basics: non-empty bucket replace fails with BucketNotEmpty, after versioning was destroyed",
  has(a, "aws_s3_bucket_versioning.reports: Destruction complete", "api error BucketNotEmpty: The bucket you tried to delete is not empty") && !a.includes("Apply complete!") && !a.includes("aws_s3_bucket.reports: Creating..."), a);
check("basics: failure status shown", (await txt("apply-sum")).startsWith("Apply stopped with an error"));
p = await txt("plan-out");
check("basics: after partial failure, plan = replace bucket + create versioning", has(p, "aws_s3_bucket.reports must be replaced", "aws_s3_bucket_versioning.reports will be created", "Plan: 2 to add, 0 to change, 1 to destroy."), p);
check("basics: versioning shows Suspended on old bucket", (await txt("r-bucket")).includes("Suspended"));
await click("b-empty");
await click("b-apply");
a = await txt("apply-out");
check("basics: after emptying, apply completes", a.includes("Apply complete! Resources: 2 added, 0 changed, 1 destroyed.") && (await txt("r-bucket")).includes("example-reports-dev-2"), a);
await setv("f-bucket", "Bad_Name");
check("basics: invalid bucket name disables apply", (await disabled("b-apply")) && (await txt("plan-sum")) === "Invalid bucket name");
await setv("f-bucket", "example-reports-dev-2");
await click("b-destroy");
a = await txt("apply-out");
check("basics: destroy deletes all three, dependents first", a.includes("Destroy complete! Resources: 3 destroyed.") && a.indexOf("aws_s3_bucket_versioning.reports: Destroying") < a.indexOf("aws_s3_bucket.reports: Destroying"), a);
p = await txt("plan-out");
check("basics: after destroy, plan wants 3 creates again", p.includes("Plan: 3 to add, 0 to change, 0 to destroy."), p);
await sel("#steps button:nth-child(2)");
check("basics: init shows the newest 6.x, not 6.0.0", has(await txt("step-msg"), 'matching "~> 6.0"', "v6.x.y") && !(await txt("step-msg")).includes("v6.0.0"));
await sel("#steps button:nth-child(4)");
check("basics: workflow apply step shows real apply output", has(await txt("step-msg"), "$ terraform apply", "Enter a value: yes", "Apply complete! Resources: 3 added"));
await sel("#steps button:nth-child(5)");
check("basics: workflow plan-again step shows No changes", (await txt("step-msg")).includes("No changes."));
await sel('#blk-seg [data-b="ref"]');
check("basics: references block highlights the two references", (await s.ev("[...document.querySelectorAll('#hcl span.on')].map(e => e.textContent).join('|')")) === "aws_s3_bucket.reports.id|data.aws_ami.al2023.id"
  && (await s.ev("document.querySelector('#blk-seg [data-b=ref]').getAttribute('aria-pressed')")) === "true");

// Regression: a destroy that hits BucketNotEmpty reports "Destroy stopped", not "Apply stopped"
await s.goto(s.BASE + "iac/terraform-basics.html");
await click("b-apply"); await click("b-upload"); await click("b-destroy");
check("basics: a destroy that fails says Destroy stopped, not Apply stopped", (await txt("apply-sum")).startsWith("Destroy stopped with an error"), await txt("apply-sum"));

/* ---------------- Terraform State ---------------- */
await s.goto(s.BASE + "iac/terraform-state.html");
check("state: lab 1 starts with one resource in state and AWS", (await txt("l-state")) === "aws_s3_bucket.reports" && (await txt("l-aws")).includes("example-reports-prod"));
await click("l-race");
check("state: with lockfile, Bob gets Error acquiring the state lock", has(await txt("l-bob"), "Error: Error acquiring the state lock", "PreconditionFailed", "Who:       alice@alice-laptop"));
check("state: with lockfile, Alice's apply succeeds with lock messages", has(await txt("l-alice"), "Acquiring state lock", "Apply complete! Resources: 1 added", "Releasing state lock"));
check("state: with lockfile, state and AWS agree (no orphan)", (await txt("l-serial")) === "8" && (await s.ev("document.querySelectorAll('#l-aws .orphan').length")) === 0 && (await txt("l-state")).includes("aws_iam_role.orders_app"));
await click("l-bretry");
check("state: Bob's retry adds his role on top (serial 9, 3 resources)", (await txt("l-serial")) === "9" && (await s.ev("document.querySelectorAll('#l-state li').length")) === 3 && (await txt("l-bob")).includes("aws_iam_role.orders_app: Refreshing state"));
await sel('[data-lock="false"]');
check("state: switching to no locking resets lab", (await txt("l-serial")) === "7" && (await s.ev("document.querySelector('[data-lock=\"false\"]').getAttribute('aria-pressed')")) === "true");
await click("l-race");
check("state: without locking, both applies succeed", (await txt("l-alice")).includes("Apply complete!") && (await txt("l-bob")).includes("Apply complete!") && !(await txt("l-bob")).includes("lock"));
check("state: without locking, last write wins: orders_app lost from state and orphaned in AWS",
  !(await txt("l-state")).includes("orders_app") && (await txt("l-state")).includes("billing_app") && (await s.ev("[...document.querySelectorAll('#l-aws .orphan')].map(e=>e.textContent).join()")).includes("orders-app"));
await click("l-aplan");
const ap = await txt("l-alice");
check("state: Alice's next plan wants to create orders_app and destroy Bob's role", has(ap, "aws_iam_role.orders_app will be created", "aws_iam_role.billing_app will be destroyed", "Plan: 1 to add, 0 to change, 1 to destroy."), ap);
await click("l-afix");
check("state: without locking, the import transcript has no lock messages", !(await txt("l-alice")).includes("state lock"), await txt("l-alice"));
check("state: import fixes it: No changes, 3 in state, no orphans", has(await txt("l-alice"), "Import successful!", "No changes.") && (await s.ev("document.querySelectorAll('#l-aws .orphan').length")) === 0 && (await txt("l-serial")) === "9");

// Regression: fixing drift by changing the code, then apply with an empty plan, must save the refreshed state
await click("d-tag"); await click("d-accept"); await click("d-apply");
check("state: apply with an empty plan saves the console tag into state", (await txt("d-state")).includes("CostCenter=1234"), await txt("d-state"));
await click("d-plan");
check("state: after accepting the drift, plan is No changes and not shown as an error",
  (await txt("d-sum")).startsWith("No changes.") && !(await s.ev("document.getElementById('d-sum').className")).includes("bad"), await s.ev("document.getElementById('d-sum').className"));
await s.goto(s.BASE + "iac/terraform-state.html");
let d = await txt("d-out");
check("state: lab 2 starts clean", d.includes("No changes.") && !d.includes("changed outside"), d);
await click("d-tag");
d = await txt("d-out");
check("state: console tag shows drift then a plan to remove it", has(d, "Note: Objects have changed outside of Terraform", "# aws_s3_bucket.reports has changed", '+ "CostCenter" = "1234"',
  "aws_s3_bucket.reports will be updated in-place", '- "CostCenter" = "1234" -> null', "Plan: 0 to add, 1 to change, 0 to destroy."), d);
check("state: drift section comes before the plan", d.indexOf("has changed") < d.indexOf("will be updated in-place"));
await click("d-suspend");
d = await txt("d-out");
check("state: suspended versioning shows as drift and planned back to Enabled", has(d, "# aws_s3_bucket_versioning.reports has changed", "Plan: 0 to add, 2 to change, 0 to destroy.") && /~ status\s+= "Enabled" -> "Suspended"/.test(d) && /~ status\s+= "Suspended" -> "Enabled"/.test(d), d);
await click("d-accept");
d = await txt("d-out");
check("state: putting the tag in code leaves only the versioning fix", d.includes("Plan: 0 to add, 1 to change, 0 to destroy.") && !d.includes('- "CostCenter"'), d);
await click("d-apply");
d = await txt("d-out");
check("state: apply fixes drift", d.includes("Apply complete! Resources: 0 added, 1 changed, 0 destroyed."), d);
await click("d-plan");
check("state: then plan says No changes", (await txt("d-out")).includes("No changes."));
await click("d-delete");
d = await txt("d-out");
check("state: deleted bucket shows has been deleted and will be created", has(d, "# aws_s3_bucket.reports has been deleted", "aws_s3_bucket.reports will be created", "Plan: 2 to add, 0 to change, 0 to destroy."), d);
await click("d-apply");
check("state: apply recreates the deleted bucket", (await txt("d-out")).includes("Apply complete! Resources: 2 added, 0 changed, 0 destroyed."));
await click("d-lose");
d = await txt("d-out");
check("state: deleting state makes Terraform plan to create everything", has(d, "aws_s3_bucket.reports will be created", "aws_s3_bucket_versioning.reports will be created", "Plan: 2 to add, 0 to change, 0 to destroy.") && !d.includes("Refreshing state"), d);
check("state: apply is blocked while state is lost and objects exist", await disabled("d-apply"));
await click("d-restore");
check("state: restoring the previous state version gives No changes", (await txt("d-out")).includes("No changes."));
await click("d-lose");
await click("d-import");
check("state: terraform import brings both back", has(await txt("d-out"), "$ terraform import aws_s3_bucket.reports example-reports-prod", "$ terraform import aws_s3_bucket_versioning.reports example-reports-prod", "Import successful!"));
await click("d-plan");
check("state: after import, plan says No changes", (await txt("d-out")).includes("No changes."));

/* ---------------- Modules ---------------- */
await s.goto(s.BASE + "iac/terraform-modules.html");
check("modules: registry example pins the v6-compatible module major (~> 5.0)", (await s.ev("document.body.textContent")).includes('version = "~> 5.0"') && !(await s.ev("document.body.textContent")).includes('version = "~> 4.0"'));
const outs = () => txt("m-outs");
check("modules: default plan for both modules", (await txt("m-sum")) === "terraform plan (both modules in one run): Plan: 6 to add, 0 to change, 0 to destroy.", await txt("m-sum"));
check("modules: dev gets 1 instance, no versioning", (await s.ev("document.querySelectorAll('#m-res-dev li').length")) === 3 && !(await txt("m-res-dev")).includes("versioning"));
check("modules: prod gets versioning[0] and 2 instances", has(await txt("m-res-prod"), "module.prod.aws_s3_bucket_versioning.this[0]", "module.prod.aws_instance.app[1]") && !(await txt("m-res-prod")).includes("app[2]"));
check("modules: outputs show bucket names and prod instance_ids", has(await outs(), 'dev_bucket = "example-reports-dev"', 'prod_bucket = "example-reports-prod"', "prod_instance_ids = [") && ((await outs()).match(/"i-0[0-9a-f]{16}",/g) || []).length === 2, await outs());
await setv("m-prod-count", "3");
check("modules: prod count 3 gives app[2] and 3 IDs", (await txt("m-res-prod")).includes("module.prod.aws_instance.app[2]") && ((await outs()).match(/"i-0[0-9a-f]{16}",/g) || []).length === 3);
await click("m-dev-ver");
check("modules: dev versioning toggle adds versioning[0] and sets aria-pressed", (await txt("m-res-dev")).includes("module.dev.aws_s3_bucket_versioning.this[0]") && (await s.ev("document.getElementById('m-dev-ver').getAttribute('aria-pressed')")) === "true");
await setv("m-dev-env", "qa");
let e = await txt("m-res-dev");
check("modules: invalid environment -> Invalid value for variable", has(e, "Error: Invalid value for variable", 'on main.tf line 5, in module "dev":', 'var.environment is "qa"', "environment must be dev, staging or prod.", "variables.tf:12,3-13"), e);
check("modules: one root: error stops prod too", (await txt("m-res-prod")).includes("Nothing planned") && (await txt("m-sum")).startsWith("Error"));
await sel('[data-layout="roots"]');
check("modules: one root per env: prod still plans, dev fails", (await txt("m-sum")).includes("envs/dev: Error") && (await txt("m-sum")).includes("envs/prod: Plan: 5 to add") && (await txt("m-res-prod")).includes("module.app.aws_instance.app[2]"), await txt("m-sum"));
check("modules: roots layout shows own state keys and tfvars", has(await txt("m-code"), "# envs/dev/terraform.tfvars", 'environment    = "qa"', 'key          = "reports/dev/terraform.tfstate"') && (await txt("m-res-prod")).includes("reports/prod/terraform.tfstate"));
await setv("m-dev-env", "dev");
await setv("m-dev-count", "7");
e = await txt("m-res-dev");
check("modules: count 7 -> validation error with value and rule location", has(e, 'on main.tf line 16, in module "app":', "instance_count = var.instance_count", "var.instance_count is 7", "instance_count must be between 1 and 4.", "variables.tf:26,3-13"), e);
await setv("m-dev-count", "1");
await setv("m-prod-env", "dev");
check("modules: two envs with same bucket name get a collision warning", (await outs()).includes("Both environments would create the bucket example-reports-dev"));
await click("m-reset");
check("modules: reset restores defaults", (await txt("m-sum")).includes("envs/dev: Plan: 2 to add, 0 to change, 0 to destroy. · envs/prod: Plan: 4 to add"), await txt("m-sum"));

check("no JS errors on any page", s.problems.length === 0, s.problems.join(" | "));
console.log(results.join("\n"));
const failed = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
quit(failed ? 1 : 0);
