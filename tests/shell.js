// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {QuickMenuToggle} from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {assert, waitFor} from './helpers.js';

const UUID = 'keep-awake@v9eq.github.io';
const NAME = 'org.gnome.SessionManager';

export async function run() {
    const xml = `<node><interface name="${NAME}"><method name="Inhibit">
        <arg type="s" direction="in"/><arg type="u" direction="in"/>
        <arg type="s" direction="in"/><arg type="u" direction="in"/>
        <arg type="u" direction="out"/></method></interface></node>`;
    const requests = [];
    const service = Gio.DBusExportedObject.wrapJSObject(xml, {
        InhibitAsync([app, xid, reason, flags], invocation) {
            assert(app === UUID && xid === 0 && reason && flags === 8, 'Expected an idle inhibitor');
            const request = {closed: false};
            requests.push(request);
            request.watchId = Gio.bus_watch_name_on_connection(Gio.DBus.session, invocation.get_sender(),
                Gio.BusNameWatcherFlags.NONE, null, () => {
                    request.closed = true;
                    Gio.bus_unwatch_name(request.watchId);
                    request.watchId = 0;
                });
            invocation.return_value(new GLib.Variant('(u)', [requests.length]));
        },
    });
    service.export(Gio.DBus.session, '/org/gnome/SessionManager');
    const ownName = () => Gio.bus_own_name_on_connection(Gio.DBus.session, NAME,
        Gio.BusNameOwnerFlags.NONE, null, null);
    let owner = ownName();

    try {
        const {menu, _indicators: indicators} = Main.panel.statusArea.quickSettings;
        const findTile = () => menu._grid.get_children()
            .find(item => item instanceof QuickMenuToggle && item.title === 'Keep Awake');
        await waitFor(() => findTile()?.reactive, 'interactive Keep Awake tile');
        const tile = findTile();
        const extension = Main.extensionManager.lookup(UUID).stateObj;
        const settings = extension.getSettings();
        const indicator = extension._indicator;
        const icon = extension._panelIcon;
        const overlay = tile.menu.actor.get_parent();
        const menuCount = overlay.get_n_children();
        assert(indicators.contains(icon), 'Icon is not in the Quick Settings indicators');
        assert(tile.toggleMode, 'Keep Awake must be a toggle');
        assert(tile.gicon.equal(icon.gicon) && icon.gicon.get_file().query_exists(null), 'Missing shared SVG');
        await waitFor(() => extension._inhibitor.state === 'off', 'session manager ready');
        assert(!tile.checked && !icon.visible && requests.length === 0, 'Keep Awake must start off');
        const labels = tile.menu._getMenuItems().map(item => item.label?.text).filter(Boolean);
        assert(labels.join(',') === 'No timer,15 minutes,30 minutes,1 hour,Keep Awake Settings',
            'The submenu should only contain timer presets and settings');
        assert(!settings.get_boolean('start-on-login'), 'Autostart must be off by default');
        assert(tile.subtitle === null, 'There should be no default mode label');
        extension._timerItems.get(900).item.activate(null);
        tile.emit('clicked', 1);
        await waitFor(() => tile.checked && icon.visible && requests.length === 1, 'manual activation');
        assert(tile.subtitle === '15 minutes', 'Timer preset was not selected');
        settings.set_boolean('show-panel-icon', false);
        await waitFor(() => !icon.visible, 'hide the active icon immediately');
        assert(tile.checked && !requests[0].closed, 'Hiding the icon must not stop Keep Awake');
        settings.set_boolean('show-panel-icon', true);
        await waitFor(() => icon.visible, 'restore the active icon immediately');
        tile.emit('clicked', 1);
        await waitFor(() => !tile.checked && !icon.visible && requests[0].closed, 'toggle off');

        tile.emit('clicked', 1);
        await waitFor(() => tile.checked && requests.length === 2, 'second activation');
        Main.sessionMode.pushMode('unlock-dialog');
        await waitFor(() => !tile.checked && !tile.visible && !icon.visible && requests[1].closed,
            'default policy stops on lock');
        Main.sessionMode.popMode('unlock-dialog');
        assert(tile.visible && !tile.checked, 'Default policy must not reactivate after unlock');

        tile.emit('clicked', 1);
        await waitFor(() => tile.checked && icon.visible && requests.length === 3, 'activation before timer expiry');
        extension._timer.restart(1);
        await waitFor(() => !tile.checked && !icon.visible && requests[2].closed, 'timer expiry');

        tile.emit('clicked', 1);
        await waitFor(() => tile.checked && requests.length === 4, 'activation before disabling');
        menu.open();
        tile.menu.open();
        assert(tile.menu.isOpen, 'Could not open the timer submenu');
        assert(Main.extensionManager.disableExtension(UUID), 'Could not disable extension');
        await waitFor(() => !findTile() && requests[3].closed && !indicators.get_children().includes(indicator),
            'disable cleanup');
        assert(overlay.get_n_children() === menuCount - 1, 'Disabling must remove the submenu actor');
        assert(!tile.menu.isOpen, 'Disabling must close the timer submenu');
        menu.close();
        settings.set_boolean('show-panel-icon', false);
        assert(Main.extensionManager.enableExtension(UUID), 'Could not re-enable extension');
        await waitFor(() => findTile()?.reactive && extension._inhibitor.state === 'off', 'tile recreation');
        assert(!findTile().checked && requests.length === 4, 'Keep Awake must stay off after re-enable');
        findTile().emit('clicked', 1);
        await waitFor(() => findTile().checked && requests.length === 5, 'activation with saved preference');
        assert(!extension._panelIcon.visible, 'Panel icon preference did not survive re-enable');
        findTile().emit('clicked', 1);
        await waitFor(() => requests[4].closed, 'cleanup after final activation');

        for (let i = 0; i < 10; i++) {
            assert(Main.extensionManager.disableExtension(UUID), 'Could not disable extension');
            await waitFor(() => !findTile(), 'tile removal');
            assert(overlay.get_n_children() === menuCount - 1, 'Submenu retained after disable');
            assert(Main.extensionManager.enableExtension(UUID), 'Could not re-enable extension');
            await waitFor(() => findTile()?.reactive, 'tile recreation after repeated enable');
            assert(overlay.get_n_children() === menuCount, 'Submenus accumulated after re-enable');
        }

        await waitFor(() => extension._inhibitor.state === 'off', 'session manager ready after re-enable');
        assert(settings.set_boolean('start-on-login', true), 'Could not enable autostart');
        assert(extension._inhibitor.state === 'off', 'Changing autostart must not activate Keep Awake immediately');
        Gio.bus_unown_name(owner);
        owner = 0;
        await waitFor(() => extension._inhibitor.state === 'unavailable', 'session manager removed');
        assert(Main.extensionManager.disableExtension(UUID), 'Could not disable extension');
        await waitFor(() => !findTile(), 'tile removal before autostart');
        assert(Main.extensionManager.enableExtension(UUID), 'Could not re-enable with autostart');
        await waitFor(() => findTile()?.reactive, 'tile with autostart enabled');
        assert(!findTile().checked && requests.length === 5, 'Autostart must wait for the session manager');
        owner = ownName();
        await waitFor(() => findTile().checked && requests.length === 6, 'autostart after session manager appears');

        Main.sessionMode.pushMode('unlock-dialog');
        await waitFor(() => !findTile().checked && requests[5].closed, 'autostarted mode stops on lock');
        Main.sessionMode.popMode('unlock-dialog');
        assert(extension._inhibitor.state === 'off', 'Autostart must not repeat on unlock');

        assert(settings.set_boolean('start-on-login', false), 'Could not disable autostart');
        assert(Main.extensionManager.disableExtension(UUID), 'Could not disable extension');
        await waitFor(() => !findTile(), 'tile removal after opting out');
        assert(Main.extensionManager.enableExtension(UUID), 'Could not re-enable without autostart');
        await waitFor(() => findTile()?.reactive && extension._inhibitor.state === 'off', 'startup with autostart off');
        assert(!findTile().checked && requests.length === 6, 'Opting out must prevent autostart');
        print('Keep Awake Quick Settings smoke check passed');
    } finally {
        if (Main.sessionMode.isLocked)
            Main.sessionMode.popMode('unlock-dialog');
        if (owner)
            Gio.bus_unown_name(owner);
        for (const request of requests) {
            if (request.watchId)
                Gio.bus_unwatch_name(request.watchId);
        }
        service.unexport();
    }
}
