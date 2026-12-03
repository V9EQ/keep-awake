// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {Key} from './settings.js';

export default class KeepAwakePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const _ = this.gettext.bind(this);
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: _('General')});

        const startup = new Adw.PreferencesGroup({title: _('Startup')});
        const autostart = new Adw.SwitchRow({
            title: _('Start on login'),
            subtitle: _('Activate Keep Awake automatically when you sign in to GNOME.'),
        });
        settings.bind(Key.START_ON_LOGIN, autostart, 'active', Gio.SettingsBindFlags.DEFAULT);
        startup.add(autostart);
        page.add(startup);

        const appearance = new Adw.PreferencesGroup({title: _('Appearance')});
        const panelIcon = new Adw.SwitchRow({
            title: _('Show panel icon'),
        });
        settings.bind(Key.SHOW_PANEL_ICON, panelIcon, 'active', Gio.SettingsBindFlags.DEFAULT);
        appearance.add(panelIcon);
        page.add(appearance);
        window.add(page);
    }
}
