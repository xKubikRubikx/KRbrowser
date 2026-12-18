const fs=require('node:fs'),path=require('node:path')
const file=path.join(__dirname,'src/chrome/browser/download/download_target_determiner.cc')
const source=fs.readFileSync(file,'utf8')
const anchor="  // Don't prompt for file types that are marked for opening automatically."
if(source.split(anchor).length!==2)throw Error('Review installer confirmation ordering')
fs.writeFileSync(file,source.replace(anchor,`#if BUILDFLAG(IS_WIN)
  // Preserve policy and explicit Save As. A site-initiated installer must not
  // silently land in the default folder, even when ordinary downloads may.
  if (filename.MatchesFinalExtension(FILE_PATH_LITERAL(".exe")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msi")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msix")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msixbundle")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".appx")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".appxbundle"))) {
    return DownloadConfirmationReason::SAVE_AS;
  }
#endif

`+anchor))
