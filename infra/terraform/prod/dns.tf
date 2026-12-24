locals {
  domain = "pote.prinplup.dev"
}

variable "cloudflare_zone_id" {
  type = string
}

resource "aws_acm_certificate" "pote" {
  region = "us-east-1"
  domain_name = local.domain
  subject_alternative_names = ["*.${local.domain}"]
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}


resource "cloudflare_dns_record" "cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.pote.domain_validation_options : dvo.domain_name => dvo
    if dvo.domain_name == local.domain
  }


 zone_id = var.cloudflare_zone_id
  name    = trimsuffix(each.value.resource_record_name, ".")
  type    = each.value.resource_record_type
  content = trimsuffix(each.value.resource_record_value, ".")
  ttl     = 60
  proxied = false
}

resource "aws_acm_certificate_validation" "pote" {
  certificate_arn = aws_acm_certificate.pote.arn
  validation_record_fqdns = [for r in cloudflare_dns_record.cert_validation : r.name]
}

resource "cloudflare_dns_record" "site" {
  for_each = toset([local.domain, "*.${local.domain}"])

  zone_id = var.cloudflare_zone_id
  name    = each.value
  type    = "CNAME"
  content = aws_cloudfront_distribution.s3_distribution.domain_name
  ttl     = 300
  proxied = false
}
