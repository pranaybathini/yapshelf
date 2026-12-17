# License decision

YapShelf is licensed under the GNU General Public License, version 3 or (at your option) any later
version (GPL-3.0-or-later). The owner chose GPL to require distributed derivatives to remain under
the same license. The full text is in the root [LICENSE](../LICENSE) file.

The source code is available in a private repository today. The license applies to distributions
under its terms. Making the repository public is a separate decision.

## Third-party software

Production dependencies use a mix of permissive licenses and the GSAP Standard License. Keep each
dependency's required notices and license text with distributions. In particular, retain Dexie's
Apache-2.0 license and NOTICE, and the SIL Open Font License for bundled fonts. Review the GSAP
Standard License terms when redistributing the website bundle.

See [the third-party license inventory](licenses/third-party.md) for the current dependency list.

## Distribution checklist

- Include the root GPL license text in source distributions.
- Include required third-party notices, Dexie's NOTICE, and font license text in extension and web
  distributions.
- Keep the GPL license file in the published MCP package when preparing it for npm. It remains
  private until a release is intentionally prepared.
- Recheck the dependency inventory and shipped notices before each release.
