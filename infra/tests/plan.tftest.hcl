# Проверка плана без облака и без ключей: провайдер подменён моком.
mock_provider "cloudru" {}

variables {
  project_id     = "00000000-0000-0000-0000-000000000000"
  admin_cidr     = "203.0.113.10/32"
  flavor_name    = "lab-flavor"
  image_id       = "11111111-1111-1111-1111-111111111111"
  ssh_public_key = "ssh-ed25519 AAAATEST lab"
}

run "plan_lab" {
  command = plan

  assert {
    condition     = length(module.vm) == 2
    error_message = "Должно быть две ВМ: bastion и mirror"
  }
  assert {
    condition     = cloudru_evolution_compute_security_group_rule.web_ssh_from_bastion.remote_ip_prefix == null
    error_message = "SSH на зеркало должен идти только из группы бастиона, не из сети"
  }
  assert {
    condition     = cloudru_evolution_compute_security_group_rule.web_http.remote_ip_prefix == var.admin_cidr
    error_message = "HTTP зеркала открыт не только админу"
  }
  assert {
    condition     = cloudru_evolution_compute_security_group_rule.bastion_ssh["ssh-admin"].remote_ip_prefix == "203.0.113.10/32"
    error_message = "SSH на бастион открыт не только админу"
  }
}

run "reject_open_ssh" {
  command = plan
  variables {
    admin_cidr = "0.0.0.0/0"
  }
  expect_failures = [var.admin_cidr]
}
