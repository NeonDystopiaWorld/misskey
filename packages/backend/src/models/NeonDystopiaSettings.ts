/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('neon_dystopia_settings')
export class MiNeonDystopiaSettings {
	@PrimaryColumn('varchar', { length: 1, primaryKeyConstraintName: 'PK_neon_dystopia_settings' })
	public id: string;

	@Column('text', { array: true, default: '{}' })
	public mediaProxyBypassInstances: string[];
}
