//! Небольшие защитные утилиты для границ доверия:
//! URL, приходящие из интерфейса, и строки, попадающие в пути файлов.

use std::net::IpAddr;
use url::{Host, Url};

/// Разрешены только публичные http(s)-адреса: без file:, data:, javascript:
/// и без обращений к localhost / локальной сети (SSRF).
pub fn validate_public_http_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Пустая ссылка".into());
    }
    let url = Url::parse(trimmed).map_err(|e| format!("Некорректная ссылка: {}", e))?;

    if !matches!(url.scheme(), "http" | "https") {
        return Err("Разрешены только http(s)-ссылки".into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Ссылки с логином/паролем не поддерживаются".into());
    }

    match url.host() {
        Some(Host::Ipv4(v4)) => {
            if !is_public_ip(IpAddr::V4(v4)) {
                return Err("Локальные и служебные адреса запрещены".into());
            }
        }
        Some(Host::Ipv6(v6)) => {
            if !is_public_ip(IpAddr::V6(v6)) {
                return Err("Локальные и служебные адреса запрещены".into());
            }
        }
        Some(Host::Domain(domain)) => {
            let host = domain.trim_end_matches('.').to_lowercase();
            if host.is_empty() {
                return Err("В ссылке нет адреса".into());
            }
            if host == "localhost"
                || host.ends_with(".localhost")
                || host.ends_with(".local")
                || host.ends_with(".internal")
                || host.ends_with(".home.arpa")
                || host.ends_with(".lan")
            {
                return Err("Локальные имена запрещены".into());
            }
        }
        _ => return Err("В ссылке нет адреса".into()),
    }

    Ok(url)
}

fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            !(v4.is_private()
                || v4.is_loopback()
                || v4.is_link_local()
                || v4.is_broadcast()
                || v4.is_documentation()
                || v4.is_unspecified()
                || v4.is_multicast()
                // 100.64.0.0/10 (CGNAT) и 198.18.0.0/15 (benchmark)
                || (v4.octets()[0] == 100 && (64..128).contains(&v4.octets()[1]))
                || (v4.octets()[0] == 198 && (v4.octets()[1] == 18 || v4.octets()[1] == 19)))
        }
        IpAddr::V6(v6) => {
            !(v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                // unique local fc00::/7 и link-local fe80::/10
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
                // IPv4-mapped адреса проверяем по вложенному IPv4
                || v6
                    .to_ipv4_mapped()
                    .map(|v4| !is_public_ip(IpAddr::V4(v4)))
                    .unwrap_or(false))
        }
    }
}

/// Проверяет адрес локального/внешнего прокси, который вводит пользователь.
pub fn validate_proxy_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("direct") {
        return Ok(trimmed.to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err("Адрес прокси содержит пробелы или управляющие символы".into());
    }

    let url = Url::parse(trimmed).map_err(|e| format!("Неверный адрес прокси: {}", e))?;
    match url.scheme() {
        "http" | "https" | "socks5" | "socks5h" | "socks4" | "socks4a" => {}
        other => {
            return Err(format!(
                "Неподдерживаемая схема прокси «{}» (нужно http/https/socks5/socks5h)",
                other
            ))
        }
    }
    if url.host_str().unwrap_or("").is_empty() {
        return Err("В адресе прокси нет хоста".into());
    }
    Ok(trimmed.to_string())
}

/// Оставляет в строке только безопасные для имени файла символы.
/// Точки намеренно заменяются: так «..» не превращается в переход по каталогам.
pub fn sanitize_component(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let cleaned = cleaned.trim_matches('_').to_string();
    if cleaned.is_empty() {
        "unknown".to_string()
    } else {
        cleaned.chars().take(120).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_private_targets() {
        for bad in [
            "http://localhost/",
            "http://127.0.0.1:8080/",
            "http://[::1]/",
            "http://192.168.1.1/",
            "http://169.254.169.254/latest/meta-data",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "https://user:pass@example.com/",
        ] {
            assert!(validate_public_http_url(bad).is_err(), "должен отклонить {bad}");
        }
        assert!(validate_public_http_url("https://soundcloud.com/artist").is_ok());
    }

    #[test]
    fn sanitizes_path_components() {
        assert_eq!(sanitize_component("../../library"), "library");
        assert_eq!(sanitize_component("sc_123"), "sc_123");
        assert_eq!(sanitize_component(""), "unknown");
    }

    #[test]
    fn validates_proxy() {
        assert!(validate_proxy_url("socks5h://127.0.0.1:1080").is_ok());
        assert!(validate_proxy_url("http://user:pass@example.com:8080").is_ok());
        assert!(validate_proxy_url("file:///etc/passwd").is_err());
        assert!(validate_proxy_url("http://evil .com").is_err());
    }
}
