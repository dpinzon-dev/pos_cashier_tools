# SPDX-License-Identifier: AGPL-3.0-only
from odoo import _
from odoo.exceptions import UserError


def pre_init_hook(env):
    if env['ir.module.module'].sudo().search_count([
        ('name', '=', 'pos_quick_entry'),
        ('state', 'in', ['installed', 'to upgrade', 'to remove']),
    ]):
        raise UserError(_('Instala POS Cashier Migration y respalda los datos; después desinstala POS Quick Entry antes de instalar POS Cashier Tools.'))


def post_init_hook(env):
    if 'pos.cashier.migration.snapshot' in env:
        snapshot = env['pos.cashier.migration.snapshot'].sudo().search([
            ('state', '=', 'captured'),
        ], order='id desc', limit=1)
        if snapshot:
            snapshot._restore('pos_cashier_tools')
