terraform {
  required_version = ">= 1.10"
  required_providers {
    cloudru = {
      source  = "cloudru/cloud"
      version = "2.1.7"
    }
  }
  # Remote state в Cloud.ru Object Storage. Ключи — только через переменные окружения
  # AWS_ACCESS_KEY_ID="<tenant_id>:<key_id>" и AWS_SECRET_ACCESS_KEY.
  backend "s3" {
    bucket                      = "devops-path-tfstate"
    key                         = "lab/terraform.tfstate"
    region                      = "ru-central-1"
    endpoints                   = { s3 = "https://s3.cloud.ru" }
    use_lockfile                = true
    skip_region_validation      = true
    skip_credentials_validation = true
    skip_requesting_account_id  = true
    skip_metadata_api_check     = true
  }
}

# Ключ сервисного аккаунта — в AUTH_KEY_ID и AUTH_SECRET, не в файлах.
provider "cloudru" {
  project_id = var.project_id
}
