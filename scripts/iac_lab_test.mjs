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
const CARN = "arn:aws:ecs:us-east-1:111122223333:cluster/";
let p = await txt("plan-out");
check("basics: empty account plans 3 creates", has(p, "aws_instance.web will be created", "aws_ecs_cluster.app will be created",
  "aws_ecs_service.web will be created", "Plan: 3 to add, 0 to change, 0 to destroy.") && !p.includes("-/+"), p);
check("basics: plan lists resources in address order", p.indexOf("aws_ecs_cluster.app will") < p.indexOf("aws_ecs_service.web will") && p.indexOf("aws_ecs_service.web will") < p.indexOf("aws_instance.web will"), p);
check("basics: service cluster is (known after apply) when cluster is new", /aws_ecs_service[\s\S]*\+ cluster\s+= \(known after apply\)/.test(p), p);
await click("b-apply");
let a = await txt("apply-out");
check("basics: apply creates cluster before service", a.indexOf("aws_ecs_cluster.app: Creating...") < a.indexOf("aws_ecs_service.web: Creating...") && a.includes("Apply complete! Resources: 3 added, 0 changed, 0 destroyed."), a);
p = await txt("plan-out");
check("basics: plan after apply says No changes", p.includes("No changes. Your infrastructure matches the configuration.") && p.includes("aws_ecs_cluster.app: Refreshing state... [id=" + CARN + "example-app-dev]"), p);
check("basics: account shows the cluster and instance", has(await txt("r-cluster"), "example-app-dev", "services1") && /i-0[0-9a-f]{16}/.test(await txt("r-inst")), await txt("r-cluster"));

await setv("f-env", "prod", "change");
p = await txt("plan-out");
check("basics: tag change is ~ update in-place", has(p, "aws_ecs_cluster.app will be updated in-place", '~ "Environment" = "dev" -> "prod"', "Plan: 0 to add, 1 to change, 0 to destroy.") && !p.includes("must be replaced"), p);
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

await setv("f-svc", false, "change");
p = await txt("plan-out");
check("basics: removing the service block is - destroy", has(p, "aws_ecs_service.web will be destroyed", "(because aws_ecs_service.web is not in configuration)", "Plan: 0 to add, 0 to change, 1 to destroy."), p);
await setv("f-svc", true, "change");

await setv("f-cluster", "example-app-dev-2");
p = await txt("plan-out");
check("basics: cluster rename replaces cluster and its service (dependency)", has(p, "aws_ecs_cluster.app must be replaced", '"example-app-dev" -> "example-app-dev-2" # forces replacement',
  "aws_ecs_service.web must be replaced", '~ cluster = "' + CARN + 'example-app-dev" -> (known after apply) # forces replacement', "Plan: 2 to add, 0 to change, 2 to destroy."), p);
await click("b-run");
check("basics: hand-run tasks show in the cluster", (await txt("r-cluster")).includes("running tasks3"), await txt("r-cluster"));
await click("b-apply");
a = await txt("apply-out");
check("basics: cluster with tasks fails with ClusterContainsTasksException, after service was destroyed",
  has(a, "aws_ecs_service.web: Destruction complete", "ClusterContainsTasksException: The Cluster cannot be deleted while Tasks are active.") && !a.includes("Apply complete!") && !a.includes("aws_ecs_cluster.app: Creating..."), a);
check("basics: failure status shown", (await txt("apply-sum")).startsWith("Apply stopped with an error"));
p = await txt("plan-out");
check("basics: after partial failure, plan = replace cluster + create service", has(p, "aws_ecs_cluster.app must be replaced", "aws_ecs_service.web will be created", "Plan: 2 to add, 0 to change, 1 to destroy."), p);
check("basics: old cluster shows 0 services", (await txt("r-cluster")).includes("services0"), await txt("r-cluster"));
await click("b-stop");
await click("b-apply");
a = await txt("apply-out");
check("basics: after stopping tasks, apply completes", a.includes("Apply complete! Resources: 2 added, 0 changed, 1 destroyed.") && (await txt("r-cluster")).includes("example-app-dev-2"), a);
await setv("f-cluster", "bad name!");
check("basics: invalid cluster name disables apply", (await disabled("b-apply")) && (await txt("plan-sum")) === "Invalid cluster name");
await setv("f-cluster", "example-app-dev-2");
await click("b-destroy");
a = await txt("apply-out");
check("basics: destroy deletes all three, dependents first", a.includes("Destroy complete! Resources: 3 destroyed.") && a.indexOf("aws_ecs_service.web: Destroying") < a.indexOf("aws_ecs_cluster.app: Destroying"), a);
p = await txt("plan-out");
check("basics: after destroy, plan wants 3 creates again", p.includes("Plan: 3 to add, 0 to change, 0 to destroy."), p);
await sel("#steps button:nth-child(2)");
check("basics: init shows the newest 6.x, not 6.0.0", has(await txt("step-msg"), 'matching "~> 6.0"', "v6.x.y") && !(await txt("step-msg")).includes("v6.0.0"));
await sel("#steps button:nth-child(4)");
check("basics: workflow apply step shows real apply output", has(await txt("step-msg"), "$ terraform apply", "Enter a value: yes", "Apply complete! Resources: 3 added"));
await sel("#steps button:nth-child(5)");
check("basics: workflow plan-again step shows No changes", (await txt("step-msg")).includes("No changes."));
await sel('#blk-seg [data-b="ref"]');
check("basics: references block highlights the two references", (await s.ev("[...document.querySelectorAll('#hcl span.on')].map(e => e.textContent).join('|')")) === "data.aws_ami.al2023.id|aws_ecs_cluster.app.id"
  && (await s.ev("document.querySelector('#blk-seg [data-b=ref]').getAttribute('aria-pressed')")) === "true");

// Regression: a destroy that hits ClusterContainsTasksException reports "Destroy stopped", not "Apply stopped"
await s.goto(s.BASE + "iac/terraform-basics.html");
await click("b-apply"); await click("b-run"); await click("b-destroy");
check("basics: a destroy that fails says Destroy stopped, not Apply stopped", (await txt("apply-sum")).startsWith("Destroy stopped with an error"), await txt("apply-sum"));

/* ---------------- Terraform State ---------------- */
await s.goto(s.BASE + "iac/terraform-state.html");
check("state: lab 1 starts with one resource in state and AWS", (await txt("l-state")) === "aws_ecs_cluster.app" && (await txt("l-aws")).includes("example-app-prod"));
await click("l-race");
check("state: with lockfile, Bob gets Error acquiring the state lock", has(await txt("l-bob"), "Error: Error acquiring the state lock", "PreconditionFailed", "Who:       alice@alice-laptop", "app/prod/terraform.tfstate"));
check("state: with lockfile, Alice's apply succeeds with lock messages", has(await txt("l-alice"), "Acquiring state lock", "aws_ecs_service.orders will be created", "Apply complete! Resources: 1 added", "Releasing state lock"));
check("state: with lockfile, state and AWS agree (no orphan)", (await txt("l-serial")) === "8" && (await s.ev("document.querySelectorAll('#l-aws .orphan').length")) === 0 && (await txt("l-state")).includes("aws_ecs_service.orders"));
await click("l-bretry");
check("state: Bob's retry adds his service on top (serial 9, 3 resources)", (await txt("l-serial")) === "9" && (await s.ev("document.querySelectorAll('#l-state li').length")) === 3 && (await txt("l-bob")).includes("aws_ecs_service.orders: Refreshing state"));
await sel('[data-lock="false"]');
check("state: switching to no locking resets lab", (await txt("l-serial")) === "7" && (await s.ev("document.querySelector('[data-lock=\"false\"]').getAttribute('aria-pressed')")) === "true");
await click("l-race");
check("state: without locking, both applies succeed", (await txt("l-alice")).includes("Apply complete!") && (await txt("l-bob")).includes("Apply complete!") && !(await txt("l-bob")).includes("lock"));
check("state: without locking, last write wins: orders lost from state and orphaned in AWS",
  !(await txt("l-state")).includes("orders") && (await txt("l-state")).includes("aws_ecs_service.billing") && (await s.ev("[...document.querySelectorAll('#l-aws .orphan')].map(e=>e.textContent).join()")).includes("ECS service orders"));
await click("l-aplan");
const ap = await txt("l-alice");
check("state: Alice's next plan wants to create orders and destroy Bob's service", has(ap, "aws_ecs_service.orders will be created", "aws_ecs_service.billing will be destroyed", "Plan: 1 to add, 0 to change, 1 to destroy."), ap);
check("state: log explains the not-idempotent failure", (await txt("l-log")).includes("Creation of service was not idempotent"));
await click("l-afix");
check("state: without locking, the import transcript has no lock messages", !(await txt("l-alice")).includes("state lock"), await txt("l-alice"));
check("state: import fixes it: No changes, 3 in state, no orphans", has(await txt("l-alice"), "terraform import aws_ecs_service.orders example-app-prod/orders", "Import successful!", "No changes.") && (await s.ev("document.querySelectorAll('#l-aws .orphan').length")) === 0 && (await txt("l-serial")) === "9");

// Regression: fixing drift by changing the code, then apply with an empty plan, must save the refreshed state
await click("d-tag"); await click("d-accept"); await click("d-apply");
check("state: apply with an empty plan saves the console tag into state", (await txt("d-state")).includes("CostCenter=1234"), await txt("d-state"));
await click("d-plan");
check("state: after accepting the drift, plan is No changes and not shown as an error",
  (await txt("d-sum")).startsWith("No changes.") && !(await s.ev("document.getElementById('d-sum').className")).includes("bad"), await s.ev("document.getElementById('d-sum').className"));
await s.goto(s.BASE + "iac/terraform-state.html");
let d = await txt("d-out");
check("state: lab 2 starts clean", d.includes("No changes.") && !d.includes("changed outside") && d.includes("aws_instance.web: Refreshing state... [id=i-0abcdef1234567890]"), d);
await click("d-tag");
d = await txt("d-out");
check("state: console tag shows drift then a plan to remove it", has(d, "Note: Objects have changed outside of Terraform", "# aws_instance.web has changed", '+ "CostCenter" = "1234"',
  "aws_instance.web will be updated in-place", '- "CostCenter" = "1234" -> null', "Plan: 0 to add, 1 to change, 0 to destroy."), d);
check("state: drift section comes before the plan", d.indexOf("has changed") < d.indexOf("will be updated in-place"));
await click("d-ssh");
d = await txt("d-out");
check("state: SSH opened in console shows as drift and planned to be removed", has(d, "# aws_security_group.web has changed", "aws_security_group.web will be updated in-place", "Plan: 0 to add, 2 to change, 0 to destroy.")
  && /\+ from_port\s+= 22/.test(d) && /- from_port\s+= 22/.test(d), d);
await click("d-accept");
d = await txt("d-out");
check("state: putting the tag in code leaves only the security group fix", d.includes("Plan: 0 to add, 1 to change, 0 to destroy.") && !d.includes('- "CostCenter"'), d);
await click("d-apply");
d = await txt("d-out");
check("state: apply fixes drift", d.includes("Apply complete! Resources: 0 added, 1 changed, 0 destroyed.") && d.includes("aws_security_group.web: Modifications complete"), d);
await click("d-plan");
check("state: then plan says No changes", (await txt("d-out")).includes("No changes."));
await click("d-delete");
d = await txt("d-out");
check("state: terminated instance shows has been deleted and will be created", has(d, "# aws_instance.web has been deleted", "aws_instance.web will be created", "Plan: 1 to add, 0 to change, 0 to destroy."), d);
await click("d-apply");
check("state: apply launches a new instance with a new ID", (await txt("d-out")).includes("Apply complete! Resources: 1 added, 0 changed, 0 destroyed.") && /i-0[0-9a-f]{16}/.test(await txt("d-state")) && !(await txt("d-state")).includes("i-0abcdef1234567890"), await txt("d-state"));
await click("d-lose");
d = await txt("d-out");
check("state: deleting state makes Terraform plan to create everything", has(d, "aws_instance.web will be created", "aws_security_group.web will be created", "Plan: 2 to add, 0 to change, 0 to destroy.") && !d.includes("Refreshing state"), d);
check("state: apply is blocked while state is lost and objects exist", await disabled("d-apply"));
await click("d-restore");
check("state: restoring the previous state version gives No changes", (await txt("d-out")).includes("No changes."));
await click("d-lose");
await click("d-import");
check("state: terraform import brings both back", has(await txt("d-out"), "$ terraform import aws_instance.web i-0", "$ terraform import aws_security_group.web sg-0123456789abcdef0", "Import successful!"));
await click("d-plan");
check("state: after import, plan says No changes", (await txt("d-out")).includes("No changes."));
await sel("#steps button:nth-child(4)");
check("state: step-through compare shows an in-place tag change on the instance", has(await txt("step-msg"), "aws_instance.web will be updated in-place", '+ "Owner"'));

/* ---------------- Modules ---------------- */
await s.goto(s.BASE + "iac/terraform-modules.html");
check("modules: registry example pins the v6-compatible module major (~> 6.0)", (await s.ev("document.body.textContent")).includes('terraform-aws-modules/ec2-instance/aws') && (await s.ev("document.body.textContent")).includes('version = "~> 6.0"'));
const outs = () => txt("m-outs");
check("modules: default plan for both modules", (await txt("m-sum")) === "terraform plan (both modules in one run): Plan: 6 to add, 0 to change, 0 to destroy.", await txt("m-sum"));
check("modules: dev gets cluster + 1 instance, no alarm", (await s.ev("document.querySelectorAll('#m-res-dev li').length")) === 3 && (await txt("m-res-dev")).includes("module.dev.aws_ecs_cluster.this") && !(await txt("m-res-dev")).includes("alarm"));
check("modules: prod gets alarm cpu[0] and 2 instances", has(await txt("m-res-prod"), "module.prod.aws_cloudwatch_metric_alarm.cpu[0]", "module.prod.aws_instance.app[1]") && !(await txt("m-res-prod")).includes("app[2]"));
check("modules: outputs show cluster names and prod instance_ids", has(await outs(), 'dev_cluster = "example-app-dev"', 'prod_cluster = "example-app-prod"', "prod_instance_ids = [") && ((await outs()).match(/"i-0[0-9a-f]{16}",/g) || []).length === 2, await outs());
await setv("m-prod-count", "3");
check("modules: prod count 3 gives app[2] and 3 IDs", (await txt("m-res-prod")).includes("module.prod.aws_instance.app[2]") && ((await outs()).match(/"i-0[0-9a-f]{16}",/g) || []).length === 3);
await click("m-dev-alarm");
check("modules: dev alarms toggle adds cpu[0] and sets aria-pressed", (await txt("m-res-dev")).includes("module.dev.aws_cloudwatch_metric_alarm.cpu[0]") && (await s.ev("document.getElementById('m-dev-alarm').getAttribute('aria-pressed')")) === "true");
await setv("m-dev-env", "qa");
let e = await txt("m-res-dev");
check("modules: invalid environment -> Invalid value for variable", has(e, "Error: Invalid value for variable", 'on main.tf line 5, in module "dev":', 'var.environment is "qa"', "environment must be dev, staging or prod.", "variables.tf:12,3-13"), e);
check("modules: one root: error stops prod too", (await txt("m-res-prod")).includes("Nothing planned") && (await txt("m-sum")).startsWith("Error"));
await sel('[data-layout="roots"]');
check("modules: one root per env: prod still plans, dev fails", (await txt("m-sum")).includes("envs/dev: Error") && (await txt("m-sum")).includes("envs/prod: Plan: 5 to add") && (await txt("m-res-prod")).includes("module.app.aws_instance.app[2]"), await txt("m-sum"));
check("modules: roots layout shows own state keys and tfvars", has(await txt("m-code"), "# envs/dev/terraform.tfvars", 'environment    = "qa"', 'key          = "app/dev/terraform.tfstate"') && (await txt("m-res-prod")).includes("app/prod/terraform.tfstate"));
await setv("m-dev-env", "dev");
await setv("m-dev-count", "7");
e = await txt("m-res-dev");
check("modules: count 7 -> validation error with value and rule location", has(e, 'on main.tf line 16, in module "app":', "instance_count = var.instance_count", "var.instance_count is 7", "instance_count must be between 1 and 4.", "variables.tf:26,3-13"), e);
await setv("m-dev-count", "1");
await setv("m-prod-env", "dev");
check("modules: two envs with same cluster name get a collision warning", (await outs()).includes("Both environments would use the ECS cluster example-app-dev"));
await click("m-reset");
check("modules: reset restores defaults", (await txt("m-sum")).includes("envs/dev: Plan: 2 to add, 0 to change, 0 to destroy. · envs/prod: Plan: 4 to add"), await txt("m-sum"));
await sel("#steps button:nth-child(4)");
check("modules: step 4 shows ECS cluster, container instances and the optional alarm", has(await txt("step-msg"), 'resource "aws_ecs_cluster" "this"', "ECS_CLUSTER=", "count               = var.alarms ? 1 : 0"));

/* ---------------- Lab: GitHub to AWS ---------------- */
await s.goto(s.BASE + "iac/aws-lab.html");
check("lab: 8 stages, stage 0 shown first", (await s.ev("document.querySelectorAll('#steps button').length")) === 8 && (await txt("stage")).includes("Stage 0"));
await sel("#steps button:nth-child(4)");
check("lab: first deploy stage lights the website, database and OIDC wire, not ECS",
  (await s.ev("['n-web','n-db','n-ssm','w-oidc'].every(id => document.getElementById(id).classList.contains('on'))")) && !(await s.ev("document.getElementById('n-ecs').classList.contains('on')")));
check("lab: first deploy stage shows the OIDC sign-in and the plan count", has(await txt("stage"), "AssumeRoleWithWebIdentity", "Plan: 23 to add"));
await sel("#steps button:nth-child(5)");
check("lab: ECS stage lights ECS only in the VPC", (await s.ev("document.getElementById('n-ecs').classList.contains('on')")) && !(await s.ev("document.getElementById('n-web').classList.contains('on')")));
await sel("#steps button:nth-child(1)");
await s.ev("document.querySelectorAll('#stage input[type=checkbox]').forEach(c => { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); })");
check("lab: ticking every check marks the stage done", (await txt("steps")).includes("✓") && (await txt("progress")).includes("1 of 8 done"), await txt("progress"));
await s.goto(s.BASE + "iac/aws-lab.html");
check("lab: ticks survive a reload", (await txt("progress")).includes("1 of 8 done"), await txt("progress"));
await s.ev("localStorage.clear()");
check("lab: Next walks to the last stage, then Start over", await (async () => { for (let i = 0; i < 7; i++) await click("next"); return (await txt("next")) === "Start over" && (await txt("stage")).includes("Stage 7"); })());
check("lab: teardown stage has the bootstrap destroy command", (await txt("stage")).includes("terraform destroy          # state bucket"));

check("no JS errors on any page", s.problems.length === 0, s.problems.join(" | "));
console.log(results.join("\n"));
const failed = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
quit(failed ? 1 : 0);
