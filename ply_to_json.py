
"""
Dump PLY file data as JSON, restricting number of significant digits.
"""

import numpy as np
from plyfile import PlyData

def get_vertices(ply_file):
    ply_data = PlyData.read(ply_file)
    return np.column_stack([
        ply_data["vertex"][axis] for axis in ("x", "y", "z")
    ])

def get_faces(ply_file):
    ply_data = PlyData.read(ply_file)
    return np.array(ply_data["face"]["vertex_indices"].tolist())

def array_to_small_json_string(array, significant_digits=5):
    """Manually format a NumPy array as JSON, rounding floats to the given number of significant digits.
    """
    # flatten the array to a 1D list of values
    array = np.asarray(array).flatten()
    if array.ndim == 0:
        return format(array.item(), f".{significant_digits}g")
    return "[" + ", ".join(
        format(item, f".{significant_digits}g") for item in array
    ) + "]"

#print(array_to_small_json_string(np.array([1.234567, 2.345678, 3.456789, 123456.5])))

def dict_of_arrays_to_small_json_string(data, significant_digits=5):
    """Format a dictionary of NumPy arrays as a JSON object."""
    # error if some key contains double quote
    return "{\n" + ",\n".join(
        f"\"{key}\": {array_to_small_json_string(value, significant_digits)}"
        for key, value in data.items()
    ) + "\n}"

#print(dict_of_arrays_to_small_json_string(
#    {
#        "values": [6667, 12.34567, 234.5678, 123456.5],
#        "other": [1.234567, 2.345678, 3.456789, 123456.5]
#    }
#))

#sphere_vertices = get_vertices("sphere.ply")
#print("vertices", len(sphere_vertices), array_to_small_json_string(sphere_vertices[:3]))
#sphere_faces = get_faces("sphere.ply")
#print("faces", len(sphere_faces), array_to_small_json_string(sphere_faces[:3]))

def shapes_json(sphere_ply="sphere.ply", shape1_ply="shape1.ply", shape2_ply="shape2.ply"):
    return dict_of_arrays_to_small_json_string({
        "sphere_vertices": get_vertices(sphere_ply),
        "faces": get_faces(sphere_ply), # faces are shared
        "shape1_vertices": get_vertices(shape1_ply),
        "shape2_vertices": get_vertices(shape2_ply),
    })

if __name__ == "__main__":
    print(shapes_json())
