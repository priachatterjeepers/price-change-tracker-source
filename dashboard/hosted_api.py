"""Authenticated WSGI API; the loopback dashboard keeps using server.py.

Only a configured issuer's signed, scoped API access tokens grant HDM access.
The configured HTTPS ingress terminates TLS; Gunicorn must trust forwarding
headers only from that ingress. No cookies or forwarded identity headers grant
access. Importing this module does not open a warehouse connection.
"""
from dataclasses import dataclass
from http import HTTPStatus
import json
import logging
import os
import re
from urllib.parse import parse_qs, urlsplit

import server

LOG = logging.getLogger('price_tracker.api')
API_PATHS = {'/api/metrics', '/api/impact', '/api/pricing', '/api/pricing-model'}
MAX_QUERY_BYTES = 16_384
MAX_TOKEN_BYTES = 16_384


def https_url(value, name, origin=False):
    parsed = urlsplit(value)
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username or
            parsed.password or parsed.query or parsed.fragment or
            (origin and parsed.path)):
        raise ValueError(f'{name} must be an explicit HTTPS {"origin" if origin else "URL"}.')
    # Accessing .port also validates malformed port values.
    parsed.port
    return value


@dataclass(frozen=True)
class Settings:
    origin: str
    public_origin: str
    issuer: str
    audience: str
    jwks_url: str
    scope: str
    algorithm: str

    @classmethod
    def from_env(cls, env=None):
        env = os.environ if env is None else env
        names = ('HDM_API_PUBLIC_ORIGIN', 'HDM_OIDC_ISSUER', 'HDM_OIDC_AUDIENCE',
                 'HDM_OIDC_JWKS_URL', 'HDM_OIDC_REQUIRED_SCOPE', 'HDM_DSN')
        if any(not env.get(name, '').strip() for name in names):
            raise ValueError('Hosted API requires explicit public origin, OIDC issuer, audience, JWKS URL, scope and HDM DSN configuration.')
        if not re.fullmatch(r'[\w -]+', env['HDM_DSN']):
            raise ValueError('Invalid hosted DSN name.')
        algorithm = env.get('HDM_OIDC_ALGORITHM', 'RS256')
        if algorithm not in ('RS256', 'ES256'):
            raise ValueError('Use one approved asymmetric JWT algorithm: RS256 or ES256.')
        scope = env['HDM_OIDC_REQUIRED_SCOPE']
        if len(scope) > 200 or re.search(r'\s', scope):
            raise ValueError('Configure exactly one required API permission scope.')
        return cls(
            https_url(env.get('HDM_ALLOWED_ORIGIN', 'https://akumodi.github.io'), 'HDM_ALLOWED_ORIGIN', True),
            https_url(env['HDM_API_PUBLIC_ORIGIN'], 'HDM_API_PUBLIC_ORIGIN', True),
            https_url(env['HDM_OIDC_ISSUER'], 'HDM_OIDC_ISSUER'),
            env['HDM_OIDC_AUDIENCE'],
            https_url(env['HDM_OIDC_JWKS_URL'], 'HDM_OIDC_JWKS_URL'),
            scope, algorithm,
        )


class AccessDenied(Exception):
    pass


class PermissionDenied(AccessDenied):
    pass


class IdentityUnavailable(Exception):
    pass


class JWTVerifier:
    def __init__(self, settings):
        import jwt
        self.jwt, self.settings = jwt, settings
        # URL comes only from deployment configuration, never a token's jku/x5u.
        self.keys = jwt.PyJWKClient(settings.jwks_url, timeout=5, lifespan=300)

    def __call__(self, token):
        jwt, settings = self.jwt, self.settings
        try:
            header = jwt.get_unverified_header(token)
            if header.get('alg') != settings.algorithm or not isinstance(header.get('kid'), str) or not header['kid']:
                raise AccessDenied()
            # Reject unsupported critical-header extensions rather than ignoring them.
            if header.get('crit') or header.get('jku') or header.get('x5u'):
                raise AccessDenied()
            key = self.keys.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token, key.key, algorithms=[settings.algorithm],
                audience=settings.audience, issuer=settings.issuer,
                options={'require': ['exp', 'iat', 'iss', 'aud', 'sub']},
                leeway=30,
            )
            # A dedicated API audience + permission distinguishes access tokens
            # from ID tokens; the IdP must issue this scope only to allowed users.
            scope = claims.get('scope', '')
            if not isinstance(scope, str) or settings.scope not in scope.split():
                raise PermissionDenied()
            if not isinstance(claims['sub'], str) or not claims['sub'].strip():
                raise AccessDenied()
            return claims
        except jwt.PyJWKClientConnectionError:
            raise IdentityUnavailable() from None
        except jwt.PyJWTError:
            raise AccessDenied() from None


def request_arguments(path, query):
    """Validate the complete fixed request contract before opening the DSN."""
    if len(query.encode('utf-8')) > MAX_QUERY_BYTES:
        raise ValueError('Too many filter values. Narrow the selection.')
    params = parse_qs(query, keep_blank_values=True, strict_parsing=True, max_num_fields=8)
    if path == '/api/pricing-model':
        import pricing_model_api
        return pricing_model_api.request_arguments(query)
    if path == '/api/pricing':
        import pricing_api
        if set(params) != {'settings'} or len(params['settings']) != 1:
            raise ValueError('Invalid pricing request.')
        settings = json.loads(params['settings'][0])
        pricing_api.validate(settings)
        return {'pricing_settings': settings}
    allowed = {'site', 'settings'} if path == '/api/impact' else {'start', 'end', 'site', 'dimensions', 'filters', 'control'}
    if set(params) - allowed or any(len(value) != 1 for value in params.values()):
        raise ValueError('Unsupported or duplicate query parameter.')
    params = {key: value[0] for key, value in params.items()}
    site = params.get('site', 'US')
    server.site_config(site)
    if path == '/api/impact':
        analysis = json.loads(params.get('settings', '{}'))
        dates = server.validate_analysis(analysis)
        args = {'start': str(dates[0]), 'end': str(dates[3]), 'dimensions': server.DIMENSIONS,
                'site': site, 'analysis': analysis}
    else:
        args = {'start': params.get('start', ''), 'end': params.get('end', ''),
                'dimensions': params.get('dimensions', ','.join(server.DEFAULT_DIMS)).split(','),
                'filters': json.loads(params.get('filters', '{}')),
                'control': json.loads(params.get('control', '{}')), 'site': site}
        if not isinstance(args['filters'], dict) or not isinstance(args['control'], dict):
            raise ValueError('Filter and control selections must be objects.')
    # Preserve the existing date, dimension, filter and read-only SQL allowlists.
    server.queries(**args, include_revenue=True)
    return args


def hosted_query_error(exc):
    message = str(exc).lower()
    if 'limit cannot exceed threshold' in message:
        return 'The warehouse rejected the result size. Contact the dashboard service owner.'
    if 'timeout' in message or 'timed out' in message or 'cancelled' in message:
        return 'The HDM query timed out. Retry or narrow the date range.'
    if 'permission' in message or 'not authorized' in message:
        return 'The dashboard service identity cannot read the requested HDM tables. Contact the service owner.'
    if 'table_or_view_not_found' in message or 'unresolved_column' in message:
        return 'The selected reporting tables do not match the dashboard. Contact the service owner.'
    return 'The HDM service is temporarily unavailable. Retry shortly or contact the dashboard service owner.'


class HostedAPI:
    def __init__(self, settings, verifier, fetcher=None):
        self.settings, self.verifier = settings, verifier
        self.fetcher = server.fetch_data if fetcher is None else fetcher

    def __call__(self, environ, start_response):
        origin = environ.get('HTTP_ORIGIN', '')
        method, path = environ.get('REQUEST_METHOD', ''), environ.get('PATH_INFO', '')

        def respond(status, data=None, extra=()):
            body = b'' if data is None else json.dumps(data, default=server.encode, allow_nan=False).encode('utf-8')
            headers = [('Content-Type', 'application/json; charset=utf-8'), ('Content-Length', str(len(body))),
                       ('Cache-Control', 'no-store, private'), ('Pragma', 'no-cache'),
                       ('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'no-referrer'),
                       ('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'"),
                       ('Vary', 'Origin')]
            if environ.get('wsgi.url_scheme') == 'https':
                headers.append(('Strict-Transport-Security', 'max-age=31536000'))
            if origin == self.settings.origin:
                headers.append(('Access-Control-Allow-Origin', origin))
                headers.append(('Access-Control-Expose-Headers', 'Retry-After'))
            headers.extend(extra)
            start_response(f'{status} {HTTPStatus(status).phrase}', headers)
            return [body]

        if origin and origin != self.settings.origin:
            return respond(403, {'error': 'This dashboard origin is not allowed.'})
        if path == '/healthz' and method == 'GET':
            # Liveness only: no schema, DSN, identity settings or warehouse probe.
            return respond(200, {'status': 'ok'})
        if path not in API_PATHS:
            return respond(404, {'error': 'Not found.'})
        if method not in ('GET', 'OPTIONS'):
            return respond(405, {'error': 'Only read-only GET requests are supported.'}, [('Allow', 'GET, OPTIONS')])
        if environ.get('wsgi.url_scheme') != 'https' or environ.get('HTTP_HOST') != urlsplit(self.settings.public_origin).netloc:
            return respond(403, {'error': 'Use the configured HTTPS API endpoint.'})
        if method == 'OPTIONS':
            requested_headers = {h.strip().lower() for h in environ.get('HTTP_ACCESS_CONTROL_REQUEST_HEADERS', '').split(',') if h.strip()}
            if origin != self.settings.origin or environ.get('HTTP_ACCESS_CONTROL_REQUEST_METHOD') != 'GET' or requested_headers - {'authorization', 'accept'}:
                return respond(403, {'error': 'Unsupported preflight request.'})
            return respond(204, extra=[('Access-Control-Allow-Methods', 'GET, OPTIONS'),
                                       ('Access-Control-Allow-Headers', 'Authorization, Accept'),
                                       ('Access-Control-Max-Age', '600')])
        auth = environ.get('HTTP_AUTHORIZATION', '')
        if len(auth) > MAX_TOKEN_BYTES + 7:
            return respond(401, {'error': 'Invalid sign-in credentials.'}, [('WWW-Authenticate', 'Bearer')])
        parts = auth.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer' or len(parts[1]) > MAX_TOKEN_BYTES:
            return respond(401, {'error': 'Sign in to access live HDM data.'}, [('WWW-Authenticate', 'Bearer')])
        try:
            self.verifier(parts[1])
        except PermissionDenied:
            return respond(403, {'error': 'Your account does not have dashboard access.'})
        except AccessDenied:
            return respond(401, {'error': 'Your sign-in has expired or is invalid. Sign in again.'}, [('WWW-Authenticate', 'Bearer error="invalid_token"')])
        except Exception:
            LOG.warning('Identity validation unavailable')
            return respond(503, {'error': 'Sign-in validation is temporarily unavailable. Retry shortly.'})
        try:
            args = request_arguments(path, environ.get('QUERY_STRING', ''))
        except (ValueError, TypeError, OverflowError):
            return respond(400, {'error': 'Invalid dates, dimensions or group selections. Check the filters and try again.'})
        try:
            if path == '/api/pricing-model':
                import pricing_model_api
                return respond(200, pricing_model_api.fetch(**args))
            if path == '/api/pricing':
                import pricing_api
                return respond(200, pricing_api.fetch(args['pricing_settings']))
            return respond(200, self.fetcher(**args, error_formatter=hosted_query_error))
        except server.QueryBusy:
            return respond(429, {'error': 'An HDM query is already running. Retry after it completes.'}, [('Retry-After', '10')])
        except Exception as exc:
            # Raw ODBC diagnostics may contain credentials or SQL. Never log them.
            LOG.warning('HDM request failed (%s)', type(exc).__name__)
            return respond(503, {'error': hosted_query_error(exc)})


def create_app():
    settings = Settings.from_env()
    return HostedAPI(settings, JWTVerifier(settings))
