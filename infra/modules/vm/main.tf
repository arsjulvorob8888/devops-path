terraform {
  required_providers {
    cloudru = { source = "cloudru/cloud" }
  }
}

variable "project_id" { type = string }
variable "zone" { type = string }
variable "name" { type = string }
variable "subnet_id" { type = string }
variable "security_group" { type = string }
variable "public" { type = bool }
variable "flavor_name" { type = string }
variable "image_id" { type = string }
variable "disk_type" { type = string }
variable "ssh_public_key" { type = string }
variable "run_image" {
  description = "Если задан — cloud-init ставит Docker и запускает этот образ на порту 8080"
  type        = string
  default     = ""
}
variable "disk_size" {
  type    = number
  default = 10
}

resource "cloudru_evolution_compute_interface" "this" {
  project_id      = var.project_id
  zone            = { name = var.zone }
  name            = "${var.name}-nic"
  subnet          = { id = var.subnet_id }
  security_groups = [{ id = var.security_group }]
}

resource "cloudru_evolution_compute_external_ip" "this" {
  count             = var.public ? 1 : 0
  project_id        = var.project_id
  zone              = { name = var.zone }
  name              = "${var.name}-ip"
  network_interface = { id = cloudru_evolution_compute_interface.this.id }
}

resource "cloudru_evolution_compute_disk" "boot" {
  project_id = var.project_id
  zone       = { name = var.zone }
  name       = "${var.name}-boot"
  size       = var.disk_size
  bootable   = true
  disk_type  = { name = var.disk_type }
  image      = { id = var.image_id }
}

resource "cloudru_evolution_compute_vm" "this" {
  project_id         = var.project_id
  zone               = { name = var.zone }
  name               = var.name
  flavor             = { name = var.flavor_name }
  disks              = [{ id = cloudru_evolution_compute_disk.boot.id }]
  network_interfaces = [{ id = cloudru_evolution_compute_interface.this.id }]
  cloud_init_userdata = templatefile("${path.module}/cloud-init.yaml", {
    ssh_public_key = var.ssh_public_key
    run_image      = var.run_image
  })
}

output "private_ip" { value = cloudru_evolution_compute_interface.this.ip_address }
output "public_ip" { value = var.public ? cloudru_evolution_compute_external_ip.this[0].ip_address : null }
