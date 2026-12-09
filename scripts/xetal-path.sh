# Sourced by scripts/xetal-to-forma.sh and scripts/check.sh: sets
# XETAL_PATH for the models' programs and xtl/'s libraries:
#   xtl                         this repository's libraries (Forma.xtl, ...)
#   X_eTaL-libraries            every libs/<Name>/src of ../X_eTaL-libraries
#                               (or XETAL_LIBRARIES), as its README says
#   X_eTaL-extensions           .../extensions/cell/lib (CellModels.xtl),
#                               .../blender/lib (Bpy.xtl, Cycles.xtl) and
#                               .../blender/demos (NeonCity.xtl, the city);
#                               xtl/CellParts.xtl also reads the cell's parts/,
#                               circuits/ and rigs/ there, from the repo root
#   X_eTaL-tensors              every libs/<Name>/src of ../X_eTaL-tensors
#                               (Tensor, Layout, Contract, ...: the tensor models)
# LIBRARIES_COMMIT, EXTENSIONS_COMMIT and TENSORS_COMMIT are the commits the models were made
# with; a checkout at another one is reported, not refused. Sets libpath to
# the X_eTaL-libraries part ("" if that checkout is missing).
libs=${XETAL_LIBRARIES:-../X_eTaL-libraries}
libpath=""
if [[ -d "$libs/libs" ]]; then
  libpath=$(ls -d "$libs"/libs/*/src | paste -sd: -)
  have=$(git -C "$libs" rev-parse HEAD 2>/dev/null || echo unknown)
  [[ "$have" == "$(cat LIBRARIES_COMMIT)" ]] ||
    echo "xetal-path: note: $libs is at $have, the models were made at $(cat LIBRARIES_COMMIT) (LIBRARIES_COMMIT)" >&2
fi
ext=../X_eTaL-extensions
extpath=""
if [[ -d "$ext/extensions/cell/lib" ]]; then
  extpath="$ext/extensions/cell/lib:$ext/extensions/blender/lib:$ext/extensions/blender/demos"
  have=$(git -C "$ext" rev-parse HEAD 2>/dev/null || echo unknown)
  [[ "$have" == "$(cat EXTENSIONS_COMMIT)" ]] ||
    echo "xetal-path: note: $ext is at $have, the cell models were made at $(cat EXTENSIONS_COMMIT) (EXTENSIONS_COMMIT)" >&2
fi
tens=../X_eTaL-tensors
tenpath=""
if [[ -d "$tens/libs" ]]; then
  tenpath=$(ls -d "$tens"/libs/*/src | paste -sd: -)
  have=$(git -C "$tens" rev-parse HEAD 2>/dev/null || echo unknown)
  [[ "$have" == "$(cat TENSORS_COMMIT)" ]] ||
    echo "xetal-path: note: $tens is at $have, the tensor models were made at $(cat TENSORS_COMMIT) (TENSORS_COMMIT)" >&2
fi
export XETAL_PATH="xtl${libpath:+:$libpath}${extpath:+:$extpath}${tenpath:+:$tenpath}${XETAL_PATH:+:$XETAL_PATH}"
