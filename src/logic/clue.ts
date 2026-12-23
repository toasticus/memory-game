/** The clue you write for a person, and the check that it isn't just their name. */
import type { Identity, Person } from '../model/types';
import { HOOK_WORDS } from './emoji';
import { acceptedNames, levenshtein, normalize } from './names';

/** Names that are forms of each other. A name may be in several groups. */
const SHORT_FORMS = `
abigail abby abbie gail|adam ad|addison addie|alejandro alex ale alejo|allan alan al|althea thea|alvin al|alyssa aly allie lyssa
amanda mandy manda|amelia amy millie mel|andrea andie drea|andrew andrei andy drew|angela angelica angel angie|antonio tony anton toni
ariston aris|arturo arthur art artie turo|ashley ash|avery ave|barrett barry|beatrice beatriz bea|benjamin benjie benji ben benny
bernadette bernie bern detta|bienvenido ben|brandon bran|brian bryan bry|brittany britt brit|caleb cal cale|camille cami cam millie
carlo carlos charles charlie|carol caroline carrie|cassandra cass cassie sandra|cassius cass|celeste celestino cel celes tino
christian christopher chris topher|christine kristine christina kristina chris kris chrissy tina kristy christy|clarence clare|clarita clara clare
clifford cliff|connor con|consuelo connie chelo|corazon cora cory|cornelius neil neal corny|cynthia cindy cyn|daniel danilo dan danny dani
danielle daniela dani elle|darwin dar|david dave davey|deshawn shawn sean|deborah deb debbie debby|delbert del bert|delores dolores dee lola
denise dee|dennis den denny|desmond des desi|dexter dex|diane diana di|dionisio dion dennis|divina divine|donald don donnie donny ronald
edwin ed eddie|eleuterio teryo|elijah eli|ella ellie|emerlinda linda emer|emily em emmy|emma em emmy|emmett em|enrico henry rico eric
eric erik|ernesto ernest ernie nesto|ervin erv|evelyn eve evie lyn|ezekiel zeke|felicidad feli felicity fely|ferdinand fernando ferdie fern nando
fitzgerald fitz gerald gerry|florencia florence flo flor|gabriel gabe gab|gavin gav|gary gar|gerald gerry jerry|gina regina|gregorio gregory greg gregg gory
guadalupe lupe lupita|gwyneth gwen gwyn|hannah hanna|heather heath|honeylyn honey|ignatius iggy nate ignacio|imelda mel|isabel ysabel isabella isa bella belle izzy
jacob jake jack coby|jaime james jamie jimmy jim|janelle jan nelle|jasmine jhazmine jas jazz jaz|jason jayson jay jase|javier javi
jeffrey geoffrey jeff geoff|jennifer jen jenny jenn jennie|jericho jerry eric|jerome jerry rome|jessica jessa jess jessie|jhunrey jun rey|jillian jill gillian
joanna jhoanna joanne jo joan anna|joaquin wakin quino|jocelyn joss josie joy|joel joe|john jhon jon johnny jack|jonathan jon john nathan johnny
jose joe pepe|joseph joe joey|josephine jo josie|joshua josh|jovelyn jovy jo|jovito jovanni jov jojo|juliet julie julia jules|juniper juni|justin justine jus
katherine kathryn catherine katrina katie kate kathy kat kath cathy trina|kayla kay|kelly kel|kenneth kenzo ken kenny|kevin kev|kimberly kim kimmy
leandro andro lee|leland lee|lemuel lem|leonard leo|leticia letty tish|liam william will|lily lillian lil|linda lin|lorenzo lawrence enzo renzo
larry lawrence lars|laura lauren laurie lori|lourdes lou lulu|lucas luke luca|lucian luke|lucia lucy|madison maddie maddy|marcus mark marc marco
marguerite margaret maggie marge margie rita|marjorie marge margie jorie|mariano mario marian nano|maricel mari cel|marilou mary lou|marisa mari risa
marisol mari sol|marites mari tess|marivic mary vic vicky|mark marc marcus marco|marvin marv|mary maria marie|grace gracie|matthew matt matty
megan meg meghan|melissa mel lissa missy|michael mike mikey mick mickey|michelle shelly mich chelle|miguel mike migs|mikaela michaela mika kayla mickey
milagros mila milly|mylene|nancy nan|natalie nat nate|nathaniel nathan nate nat|nestor nes|nicholas nick nicky nico nic|nicole nicky nic nikki cole
noreen nora nor|olivia liv livvy ollie|orlando lando|pacifico paco|pamela pam pammy|patricia pat patty trish tricia trisha patsy|paul paulie paolo pablo
prince princess|precious presh|rachel rachelle rach shelly|rafael raphael raf rafa ralph|ramon raymond ray|randy randall rand|reggie reginald reg|remedios remy
renato rene nato|reymart rey mart|rhoderick roderick rod rody rick|richard rick ricky rich richie dick|ricardo rick ricky|robert rob bob bobby robbie bert
rochelle shelly roch|rodel rod del|rodolfo rudolph rudy rod dolfo|rogelio roger rog|ronald ronaldo ron ronnie|romeo rome|rosa rose rosalie rosalinda rosie rosa linda
rowena weng wena|samantha sam sammy|samuel sam sammy|sarah sara sally|sharon shari|sheila shiela|cheryl sheryl sher|sofia sophia sophie sofie|stephanie steph stef stephie
steven stephen steve stevie|susan sue susie suzy suzanne|teodoro theodore teddy ted theo doro teo|teodulo ted theo teo|teresita teresa theresa terry tess tessie
thaddeus thad tad|thomas tom tommy|timothy tim timmy|tracy trace|tyler ty|valeria valerie val|vincent vince vinny vin|virgil virge|wilfredo wilfred fred will willy
william will bill billy willy liam|winifred winnie fred freddie|wyatt wy|alexander xander alex zander|ximena mena|yesenia yesi jessenia|zachary zach zack zac|zoe zoey zo
`.trim().split(/[|\n]/).map((g) => g.split(' '));

/** A clue's plain words: no accents, punctuation or possessive endings. */
const wordsOf = (s: string) => normalize(s.replace(/['’]s\b/gi, '')).split(/[\s'-]+/).filter(Boolean);

export interface ClueCheck {
  /** The clue holds the person's name, or a common form of it. Suggest a rewrite, but let them keep it. */
  tooClose: boolean;
}

/** Is this clue little more than the person's own first name? It errs on the side of letting clues through. */
export function checkClue(text: string, i: Pick<Identity, 'firstName' | 'nickname' | 'altSpellings'>): ClueCheck {
  const words = wordsOf(text);
  const joined = words.join('');
  if (!joined) return { tooClose: false };
  const hit = acceptedNames(i).some((name) => {
    const parts = wordsOf(name);
    const whole = parts.join('');
    // The whole name in two words ("mary grace"), or either half of it.
    if (parts.length > 1 && joined.includes(whole)) return true;
    return parts.some((n) => {
      const forms = new Set(SHORT_FORMS.filter((g) => g.includes(n)).flat());
      return words.some((w) => w === n || w === `${n}s` || forms.has(w)
        // Inside a longer word, short names turn up by chance: Lea in "leaf", Ken in "chicken".
        || (n.length >= 4 && w.includes(n))
        || (n.length >= 6 && w[0] === n[0] && levenshtein(w, n) <= 1));
    });
  });
  return { tooClose: hit };
}

/** Early versions saved an emoji hook. Turn each into its word, unless a clue was typed too. Returns who changed. */
export function writeOutEmojiHooks(people: Person[]): Person[] {
  const changed = (people as (Person & { hookEmoji?: string })[]).filter((p) => 'hookEmoji' in p);
  for (const p of changed) {
    p.hookNote ||= HOOK_WORDS.get(p.hookEmoji ?? '');
    delete p.hookEmoji;
  }
  return changed;
}
