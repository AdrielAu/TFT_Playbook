const LINKS = {
  wiki: "https://wiki.leagueoflegends.com/",
  units: "https://wiki.leagueoflegends.com/en-us/Module:TFTUnitData/data",
  items: "https://wiki.leagueoflegends.com/en-us/Module:TFTItemData/data",
  licence: "https://creativecommons.org/licenses/by-sa/3.0/",
  ddragon: "https://developer.riotgames.com/docs/lol#data-dragon",
};

// Wording follows Riot's Legal Jibber Jabber policy, the Riot developer portal notice,
// and Weird Gloop's attribution rules (wiki content is CC BY-SA 3.0).
export function Footer() {
  return (
    <footer className="site-foot">
      <p>
        TFT Playbook isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone
        officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties
        are trademarks or registered trademarks of Riot Games, Inc.
      </p>
      <p>
        TFT Playbook was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot
        Games does not endorse or sponsor this project.
      </p>
      <p>
        Unit traits and item recipes from the <a href={LINKS.wiki}>League of Legends Wiki</a> (
        <a href={LINKS.units}>Module:TFTUnitData/data</a>, <a href={LINKS.items}>Module:TFTItemData/data</a>),
        available under <a href={LINKS.licence}>CC BY-SA 3.0</a>. Changes were made: values were converted to JSON and
        matched to Riot Data Dragon ids. Wiki authors are credited in the page histories. Game names, costs and images
        from Riot's <a href={LINKS.ddragon}>Data Dragon</a>.
      </p>
    </footer>
  );
}
