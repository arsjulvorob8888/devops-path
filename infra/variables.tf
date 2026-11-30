variable "project_id" {
  description = "ID проекта Cloud.ru Evolution (личный кабинет → проект)"
  type        = string
}

variable "zone" {
  description = "Зона доступности"
  type        = string
  default     = "ru.AZ-1"
}

variable "subnet_cidr" {
  description = "Адресное пространство лабораторной подсети"
  type        = string
  default     = "10.10.1.0/24"
  validation {
    condition     = can(cidrhost(var.subnet_cidr, 0)) && tonumber(split("/", var.subnet_cidr)[1]) <= 28
    error_message = "Нужен CIDR не меньше /28, например 10.10.1.0/24."
  }
}

variable "admin_cidr" {
  description = "Ваш внешний IP в формате x.x.x.x/32 — только с него открыт SSH"
  type        = string
  validation {
    condition     = endswith(var.admin_cidr, "/32") && var.admin_cidr != "0.0.0.0/32"
    error_message = "Укажите один адрес /32, а не весь интернет."
  }
}

variable "flavor_name" {
  description = "Конфигурация ВМ (имя из data.cloudru_evolution_compute_flavor_collection)"
  type        = string
}

variable "image_id" {
  description = "ID образа Ubuntu 24.04 (из data.cloudru_evolution_compute_image_collection)"
  type        = string
}

variable "disk_type" {
  description = "Тип диска (из data.cloudru_evolution_compute_disk_type_collection)"
  type        = string
  default     = "SSD"
}

variable "ssh_public_key" {
  description = "Публичный SSH-ключ (содержимое ~/.ssh/id_ed25519.pub)"
  type        = string
}

variable "vms" {
  description = "ВМ лаборатории: имя → роль"
  type        = map(object({ role = string, public = bool }))
  default = {
    bastion = { role = "bastion", public = true }
    mirror  = { role = "web", public = true }
  }
}

variable "site_image" {
  description = "Образ сайта для зеркала (публикуется пайплайном M7 по тегу v*)"
  type        = string
  default     = "ghcr.io/arsjulvorob8888/devops-path:0.7.0"
}

variable "enable_nat" {
  description = "Создать SNAT-шлюз для выхода ВМ без публичного IP (платно, см. тариф)"
  type        = bool
  default     = false
}
