output "bastion_public_ip" {
  description = "Внешний адрес бастиона: ssh -J ubuntu@<этот адрес> ubuntu@<private_ip зеркала>"
  value       = module.vm["bastion"].public_ip
}

output "mirror_url" {
  description = "Зеркало сайта (открыто только с admin_cidr)"
  value       = "http://${module.vm["mirror"].public_ip}:8080/"
}

output "private_ips" {
  description = "Внутренние адреса ВМ"
  value       = { for k, m in module.vm : k => m.private_ip }
}
