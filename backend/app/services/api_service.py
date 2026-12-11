import asyncio
import ipaddress
import json
import logging
import socket
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx

from app.core.security import encrypt_data, decrypt_data
from app.models.data_source import DataSource

logger = logging.getLogger(__name__)

# Private IP ranges to block (SSRF protection)
PRIVATE_IP_RANGES = [
    ipaddress.ip_network("127.0.0.0/8"),      # localhost
    ipaddress.ip_network("10.0.0.0/8"),       # private
    ipaddress.ip_network("172.16.0.0/12"),    # private
    ipaddress.ip_network("192.168.0.0/16"),   # private
    ipaddress.ip_network("169.254.0.0/16"),   # link-local / cloud metadata
    ipaddress.ip_network("::1/128"),          # IPv6 localhost
    ipaddress.ip_network("fc00::/7"),         # IPv6 unique local
    ipaddress.ip_network("fe80::/10"),        # IPv6 link-local
]

# Allowed schemes
ALLOWED_SCHEMES = {"http", "https"}

# Request limits
MAX_RESPONSE_SIZE = 5 * 1024 * 1024  # 5 MB
MAX_REDIRECTS = 3
TIMEOUT = 10.0  # seconds


def is_private_ip(ip_str: str) -> bool:
    """Check if an IP address is in a private range."""
    try:
        ip = ipaddress.ip_address(ip_str)
        return any(ip in network for network in PRIVATE_IP_RANGES)
    except ValueError:
        return False


async def resolve_hostname(hostname: str) -> List[str]:
    """Resolve a hostname to IP addresses."""
    try:
        # Use asyncio to run socket.getaddrinfo in a thread
        loop = asyncio.get_event_loop()
        infos = await loop.run_in_executor(None, lambda: socket.getaddrinfo(hostname, None))
        ips = [info[4][0] for info in infos]
        return list(set(ips))
    except socket.gaierror:
        return []


def validate_url(url: str) -> Tuple[bool, str]:
    """Validate URL scheme and basic format."""
    parsed = urlparse(url)
    if parsed.scheme not in ALLOWED_SCHEMES:
        return False, f"Only http and https schemes are allowed, got: {parsed.scheme}"
    if not parsed.netloc:
        return False, "Invalid URL: missing host"
    return True, ""


async def check_url_safety(url: str) -> Tuple[bool, str]:
    """Check if URL resolves to a private IP (SSRF protection)."""
    parsed = urlparse(url)
    hostname = parsed.hostname
    if not hostname:
        return False, "Invalid URL: missing hostname"

    # Resolve hostname
    ips = await resolve_hostname(hostname)
    if not ips:
        return False, f"Could not resolve hostname: {hostname}"

    # Check each resolved IP
    for ip in ips:
        if is_private_ip(ip):
            return False, f"Requests to private/internal addresses are blocked: {ip}"

    return True, ""


async def safe_request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    params: Optional[Dict[str, str]] = None,
    json_data: Optional[Dict[str, Any]] = None,
    follow_redirects: bool = True,
) -> Tuple[int, Dict[str, str], bytes, float]:
    """
    Make a safe HTTP request with SSRF protection, size limits, and timeout.
    Returns: (status_code, headers, content_bytes, response_time_ms)
    """
    start_time = time.time()

    # Initial URL validation
    valid, msg = validate_url(url)
    if not valid:
        raise ValueError(msg)

    # Check initial URL safety
    safe, msg = await check_url_safety(url)
    if not safe:
        raise ValueError(msg)

    # Prepare request
    request_headers = headers or {}
    request_headers.setdefault("User-Agent", "Panelbird/1.0")

    async with httpx.AsyncClient(
        follow_redirects=False,  # We handle redirects manually
        timeout=TIMEOUT,
    ) as client:
        current_url = url
        redirects_followed = 0

        while True:
            # Make request
            try:
                if method.upper() == "GET":
                    response = await client.get(
                        current_url,
                        headers=request_headers,
                        params=params,
                    )
                elif method.upper() == "POST":
                    response = await client.post(
                        current_url,
                        headers=request_headers,
                        params=params,
                        json=json_data,
                    )
                else:
                    raise ValueError(f"Unsupported HTTP method: {method}")
            except httpx.TimeoutException:
                raise ValueError(f"Request timed out after {TIMEOUT} seconds")
            except httpx.RequestError as e:
                raise ValueError(f"Request failed: {str(e)}")

            response_time_ms = int((time.time() - start_time) * 1000)

            # Check response size
            content_length = response.headers.get("content-length")
            if content_length and int(content_length) > MAX_RESPONSE_SIZE:
                raise ValueError(f"Response too large: {content_length} bytes (max {MAX_RESPONSE_SIZE})")

            # Read body with size limit
            content = b""
            async for chunk in response.aiter_bytes():
                content += chunk
                if len(content) > MAX_RESPONSE_SIZE:
                    raise ValueError(f"Response exceeds {MAX_RESPONSE_SIZE} bytes limit")

            # Handle redirects manually
            if follow_redirects and response.is_redirect and redirects_followed < MAX_REDIRECTS:
                redirect_url = response.headers.get("location")
                if not redirect_url:
                    break

                # Resolve redirect URL
                parsed_redirect = urlparse(redirect_url)
                if not parsed_redirect.scheme:
                    # Relative redirect - resolve against current URL
                    redirect_url = httpx.URL(current_url).join(redirect_url).human_repr()

                # Validate redirect URL
                valid, msg = validate_url(redirect_url)
                if not valid:
                    raise ValueError(f"Invalid redirect URL: {msg}")

                # Check redirect URL safety
                safe, msg = await check_url_safety(redirect_url)
                if not safe:
                    raise ValueError(f"Redirect to blocked address: {msg}")

                current_url = redirect_url
                redirects_followed += 1
                continue

            return response.status_code, dict(response.headers), content, response_time_ms

    # Should not reach here
    response_time_ms = int((time.time() - start_time) * 1000)
    return 0, {}, b"", response_time_ms


def flatten_json(obj: Any, parent_key: str = "", sep: str = ".") -> Dict[str, Any]:
    """Flatten nested JSON object into dotted key paths."""
    items = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            new_key = f"{parent_key}{sep}{k}" if parent_key else k
            items.update(flatten_json(v, new_key, sep=sep))
    elif isinstance(obj, list):
        # For arrays, we don't flatten by default - handle at record level
        items[parent_key] = obj
    else:
        items[parent_key] = obj
    return items


def extract_records(data: Any, records_path: Optional[str] = None) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Extract records from JSON response.
    Supports:
    - Array of objects: [{}, {}, ...]
    - Object with array at path: {"data": {"readings": [{}, {}]}}
    - Single object: {} (treated as one record)
    - Parallel arrays (Open-Meteo format): {"hourly": {"time": [...], "temperature_2m": [...], ...}}

    Returns: (records, detected_columns)
    """
    records = []

    # If records_path is specified, navigate to it
    if records_path:
        parts = records_path.split(".")
        current = data
        for part in parts:
            if isinstance(current, dict) and part in current:
                current = current[part]
            else:
                raise ValueError(f"Records path '{records_path}' not found in response")
        data = current

    # Check for parallel arrays format (Open-Meteo hourly) - runs regardless of records_path
    # Format: {"time": [...], "temp": [...], ...} or {"hourly": {"time": [...], "temp": [...], ...}}
    parallel_arrays_data = _detect_parallel_arrays(data)
    if parallel_arrays_data:
        # Convert parallel arrays to row-per-timestep records
        records, columns = _convert_parallel_arrays(parallel_arrays_data)
        return records, columns

    # Standard processing for non-parallel-array data
    if isinstance(data, list):
        # Already an array
        pass
    elif isinstance(data, dict):
        # Look for array values in the object
        array_keys = [k for k, v in data.items() if isinstance(v, list) and len(v) > 0]
        if len(array_keys) == 1:
            # Single array found, use it
            data = data[array_keys[0]]
        elif len(array_keys) > 1:
            # Multiple arrays, can't auto-detect
            raise ValueError(f"Multiple arrays found in response: {array_keys}. Please specify records_path.")
        else:
            # No arrays, treat as single record
            data = [data]
    else:
        # Primitive value, wrap in array
        data = [data]

    # Now data should be a list
    if not isinstance(data, list):
        data = [data]

    # Process each record
    for item in data:
        if isinstance(item, dict):
            records.append(flatten_json(item))
        else:
            # Primitive value
            records.append({"value": item})

    # Detect columns from first record
    columns = []
    if records:
        columns = list(records[0].keys())

    return records, columns


def _detect_parallel_arrays(data: Any) -> Optional[Dict[str, List[Any]]]:
    """
    Detect if data contains parallel arrays (e.g., Open-Meteo hourly format).
    Returns the dict containing parallel arrays if found, else None.

    Checks both:
    - Nested format: {"hourly": {"time": [...], "temp": [...], ...}}
    - Flat format: {"time": [...], "temp": [...], ...} (after records_path navigation)
    """
    # Only process dict types
    if not isinstance(data, dict):
        return None

    # First check if data itself is a flat dict with parallel arrays
    array_values = {k: v for k, v in data.items() if isinstance(v, list) and len(v) > 0}
    if len(array_values) >= 2:
        # Check if all arrays have the same length
        lengths = [len(v) for v in array_values.values()]
        if len(set(lengths)) == 1:
            return array_values

    # Then check nested dicts for parallel arrays
    for key, value in data.items():
        if isinstance(value, dict):
            nested_arrays = {k: v for k, v in value.items() if isinstance(v, list) and len(v) > 0}
            if len(nested_arrays) >= 2:
                lengths = [len(v) for v in nested_arrays.values()]
                if len(set(lengths)) == 1:
                    return nested_arrays
    return None


def _convert_parallel_arrays(parallel_data: Dict[str, List[Any]]) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Convert parallel arrays (columns of values) to row-per-timestep records.
    Example: {"time": [...], "temp": [...], "wind": [...]}
    -> [{"time": "...", "temp": ..., "wind": ...}, ...]
    """
    if not parallel_data:
        return [], []

    # Get the number of rows (all arrays have same length)
    num_rows = len(next(iter(parallel_data.values())))
    columns = list(parallel_data.keys())

    records = []
    for i in range(num_rows):
        record = {}
        for col in columns:
            record[col] = parallel_data[col][i]
        records.append(record)

    return records, columns


async def test_api_connection(
    api_url: str,
    api_method: str = "GET",
    api_headers: Optional[List[Dict[str, str]]] = None,
    api_key: Optional[str] = None,
    api_key_location: Optional[str] = None,
    api_records_path: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Test API connection and return schema info.
    Returns: {success, message, columns, sample_data, row_count, response_time_ms}
    """
    # Prepare headers
    headers = {}
    if api_headers:
        for h in api_headers:
            if isinstance(h, dict):
                k, v = h.get("key"), h.get("value")
            else:
                k, v = h.key, h.value
            if k and v:
                headers[k] = v

    # Handle API key
    params = {}
    if api_key and api_key_location == "query":
        params["api_key"] = api_key
    elif api_key and api_key_location == "header":
        headers["Authorization"] = f"Bearer {api_key}"

    try:
        status_code, resp_headers, content, response_time_ms = await safe_request(
            api_url,
            method=api_method,
            headers=headers,
            params=params,
        )

        if status_code >= 400:
            return {
                "success": False,
                "message": f"HTTP {status_code}: {content.decode('utf-8', errors='ignore')[:200]}",
                "response_time_ms": response_time_ms,
            }

        # Parse JSON
        try:
            json_data = json.loads(content.decode("utf-8"))
        except json.JSONDecodeError:
            return {
                "success": False,
                "message": "Response is not valid JSON",
                "response_time_ms": response_time_ms,
            }

        # Extract records
        try:
            records, columns = extract_records(json_data, api_records_path)
        except ValueError as e:
            return {
                "success": False,
                "message": str(e),
                "response_time_ms": response_time_ms,
            }

        if not records:
            return {
                "success": True,
                "message": "Connected successfully (empty response)",
                "columns": [],
                "sample_data": [],
                "row_count": 0,
                "response_time_ms": response_time_ms,
            }

        # Prepare column info
        col_info = [{"name": c, "type": type(records[0].get(c, "")).__name__} for c in columns]

        # Convert records to dict format (columns as keys, values as lists)
        data_dict = {}
        for col in columns:
            data_dict[col] = [record.get(col) for record in records]

        # Sample data (first 5 records as dicts)
        sample_data = [record for record in records[:5]]

        return {
            "success": True,
            "message": "Connected successfully",
            "data": data_dict,
            "columns": col_info,
            "sample_data": sample_data,
            "row_count": len(records),
            "response_time_ms": response_time_ms,
        }

    except ValueError as e:
        return {
            "success": False,
            "message": str(e),
            "response_time_ms": 0,
        }
    except Exception as e:
        logger.exception("API test failed")
        return {
            "success": False,
            "message": f"Connection test failed: {str(e)}",
            "response_time_ms": 0,
        }


async def fetch_api_data(
    ds: DataSource,
    time_range: Optional[Dict[str, Any]] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, str]], int]:
    """
    Fetch data from API data source for panel queries.
    Returns: (records, columns, row_count)
    """
    if not ds.api_url:
        raise ValueError("API URL not configured")

    # Decrypt headers
    headers = {}
    if ds.api_headers_encrypted:
        for h in ds.api_headers_encrypted:
            if h["key"] and h["value"]:
                # Value is encrypted
                try:
                    headers[h["key"]] = decrypt_data(h["value"])
                except Exception:
                    headers[h["key"]] = h["value"]  # fallback

    # Handle API key
    params = {}
    api_key = None
    if ds.api_key_encrypted:
        try:
            api_key = decrypt_data(ds.api_key_encrypted)
        except Exception:
            api_key = ds.api_key_encrypted

    if api_key and ds.api_key_location == "query":
        params["api_key"] = api_key
    elif api_key and ds.api_key_location == "header":
        headers["Authorization"] = f"Bearer {api_key}"

    status_code, resp_headers, content, _ = await safe_request(
        ds.api_url,
        method=ds.api_method or "GET",
        headers=headers,
        params=params,
    )

    if status_code >= 400:
        raise ValueError(f"HTTP {status_code}: {content.decode('utf-8', errors='ignore')[:200]}")

    try:
        json_data = json.loads(content.decode("utf-8"))
    except json.JSONDecodeError:
        raise ValueError("Response is not valid JSON")

    records, columns = extract_records(json_data, ds.api_records_path)

    col_info = [{"name": c, "type": "string"} for c in columns]

    return records, col_info, len(records)