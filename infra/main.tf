locals {
  prefix = "dp-lab"
  zone   = { name = var.zone }
  ssh_rules = {
    ssh-admin = { port = "22", cidr = var.admin_cidr }
  }
}

resource "cloudru_evolution_vpc_vpc" "lab" {
  project_id  = var.project_id
  name        = "${local.prefix}-vpc"
  description = "Лабораторная сеть курса devops-path (M8)"
}

resource "cloudru_evolution_compute_subnet" "lab" {
  project_id     = var.project_id
  zone           = local.zone
  name           = "${local.prefix}-subnet"
  vpc_id         = cloudru_evolution_vpc_vpc.lab.id
  subnet_address = var.subnet_cidr
  routed_network = true
  dns_servers    = { value = ["8.8.8.8"] }
}

resource "cloudru_evolution_compute_security_group" "bastion" {
  project_id  = var.project_id
  zone        = local.zone
  name        = "${local.prefix}-sg-bastion"
  description = "SSH только с адреса администратора"
}

resource "cloudru_evolution_compute_security_group" "web" {
  project_id  = var.project_id
  zone        = local.zone
  name        = "${local.prefix}-sg-web"
  description = "SSH только с бастиона, HTTP 8080 только с адреса администратора"
}

resource "cloudru_evolution_compute_security_group_rule" "bastion_ssh" {
  for_each          = local.ssh_rules
  security_group_id = cloudru_evolution_compute_security_group.bastion.id
  description       = each.key
  direction         = "TRAFFIC_DIRECTION_INGRESS"
  ether_type        = "ETHER_TYPE_IPV4"
  ip_protocol       = "IP_PROTOCOL_TCP"
  port_range        = each.value.port
  remote_ip_prefix  = each.value.cidr
}

resource "cloudru_evolution_compute_security_group_rule" "web_ssh_from_bastion" {
  security_group_id     = cloudru_evolution_compute_security_group.web.id
  description           = "ssh-from-bastion"
  direction             = "TRAFFIC_DIRECTION_INGRESS"
  ether_type            = "ETHER_TYPE_IPV4"
  ip_protocol           = "IP_PROTOCOL_TCP"
  port_range            = "22"
  remote_security_group = { id = cloudru_evolution_compute_security_group.bastion.id }
}

resource "cloudru_evolution_compute_security_group_rule" "web_http" {
  security_group_id = cloudru_evolution_compute_security_group.web.id
  description       = "http-from-admin"
  direction         = "TRAFFIC_DIRECTION_INGRESS"
  ether_type        = "ETHER_TYPE_IPV4"
  ip_protocol       = "IP_PROTOCOL_TCP"
  port_range        = "8080"
  remote_ip_prefix  = var.admin_cidr
}

resource "cloudru_evolution_compute_security_group_rule" "egress" {
  for_each          = { bastion = cloudru_evolution_compute_security_group.bastion.id, web = cloudru_evolution_compute_security_group.web.id }
  security_group_id = each.value
  description       = "egress-all"
  direction         = "TRAFFIC_DIRECTION_EGRESS"
  ether_type        = "ETHER_TYPE_IPV4"
  ip_protocol       = "IP_PROTOCOL_ANY"
  port_range        = "1-65535"
  remote_ip_prefix  = "0.0.0.0/0"
}

module "vm" {
  source   = "./modules/vm"
  for_each = var.vms

  project_id     = var.project_id
  zone           = var.zone
  name           = "${local.prefix}-${each.key}"
  subnet_id      = cloudru_evolution_compute_subnet.lab.id
  security_group = each.value.role == "bastion" ? cloudru_evolution_compute_security_group.bastion.id : cloudru_evolution_compute_security_group.web.id
  public         = each.value.public
  flavor_name    = var.flavor_name
  image_id       = var.image_id
  disk_type      = var.disk_type
  ssh_public_key = var.ssh_public_key
  run_image      = each.value.role == "web" ? var.site_image : ""
}

resource "cloudru_evolution_compute_nat_gateway" "lab" {
  count       = var.enable_nat ? 1 : 0
  project_id  = var.project_id
  zone        = local.zone
  name        = "${local.prefix}-snat"
  vpc_id      = cloudru_evolution_vpc_vpc.lab.id
  description = "Выход в интернет для ВМ без публичного IP"
}
